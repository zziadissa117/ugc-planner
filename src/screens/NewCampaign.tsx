// A new campaign, typed in on one page.
//
// No brief or contract upload any more: he types the deal in. The name,
// what kind it is - media maxing, Trybe (videos sent to the brand: no
// accounts, so no platforms or logins are asked), base UGC or a retainer -
// how it pays (Base, CPM, % of ad spend, % of GMV or Base + CPM, and the
// amounts for the one picked; base UGC offers only Base and Base + CPM, and a
// retainer asks only what a month pays), how many videos, whether they have to be high quality (a
// minimum number of views), where they go, and the login for each account -
// asked for right here, under a red warning, because a campaign nobody can
// log into is the one that gets left until it is too late.
//
// How many videos is three choices, and the choice only changes the question:
//
//   Unlimited  - how many a day will you do? (10 to start)
//   1 a day    - nothing more to ask
//   Limited    - how many a day?
//
// All three store the same thing, posts_per_week = videos a day x 7. The data
// layer derives the day's quota from it; nothing here writes that.

import { useId, useState, type ReactNode } from 'react'
import { Link, useNavigate } from 'react-router-dom'

import { AccountsWarning } from '../components/AccountsEditor'
import { PayModelPicker } from '../components/PayModelPicker'
import { KNOWN_PLATFORMS } from '../components/platforms'
import { ChoiceCard } from '../components/roadmap'
import { CARD_CLASS, INPUT_CLASS, buttonClass } from '../components/styles'
import { Button, ScreenHeader, SectionLabel } from '../components/ui'
import { parseCount, parseDollarsToCents, saveFieldValue } from '../data/campaignFields'
import { CAMPAIGN_KINDS } from '../data/campaignKind'
import { plainError } from '../data/errorText'
import { PAY_MODELS, hasBasePay, hasCpm, isShare, parsePercentToBps, shareOf } from '../data/payModel'
import type { CampaignKind, PayModel } from '../data/schema'
import { useData } from '../data/useData'
import { parseViews } from '../data/views'
import { GENERATION_BRIEF_KEY } from '../hooks/generateHooks'

type Volume = 'unlimited' | 'one' | 'limited'

const VOLUMES: { id: Volume; title: string }[] = [
  { id: 'unlimited', title: 'Unlimited' },
  { id: 'one', title: '1 a day' },
  { id: 'limited', title: 'Limited' },
]

/** Where Unlimited starts: his number, from when he set this screen out. */
const UNLIMITED_PER_DAY = 10

/** Base UGC is paid per video, so only the kinds of pay with a fixed amount. */
const BASE_PAY_MODELS = PAY_MODELS.filter((option) => hasBasePay({ pay_model: option.id }))

/** One account, as typed. Becomes a campaign_accounts row on Save. */
interface AccountDraft {
  platform: string
  handle: string
  email: string
  password: string
}

export function NewCampaign() {
  const data = useData()
  const navigate = useNavigate()

  const [name, setName] = useState('')
  const [kind, setKind] = useState<CampaignKind>('media_maxing')
  const [pickedPay, setPickedPay] = useState<PayModel>('base')
  const [monthly, setMonthly] = useState('')
  const [rate, setRate] = useState('')
  const [cpm, setCpm] = useState('')
  const [share, setShare] = useState('')
  const [volume, setVolume] = useState<Volume | null>(null)
  const [perDay, setPerDay] = useState('')
  const [highQuality, setHighQuality] = useState<boolean | null>(null)
  const [minViews, setMinViews] = useState('')
  const [accounts, setAccounts] = useState<AccountDraft[]>([])
  const [ideas, setIdeas] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)

  // Only the amounts the kind of pay uses: one typed under another kind and
  // left behind is not part of this deal.
  const trybe = kind === 'trybe'
  const retainer = kind === 'retainer'
  // A retainer is paid by the month, and base UGC always has a fixed amount
  // per video: a kind of pay picked before that does not fit is not used.
  const payModel: PayModel =
    retainer || (kind === 'base' && !hasBasePay({ pay_model: pickedPay })) ? 'base' : pickedPay
  const paid = { pay_model: payModel }
  const monthlyCents = !retainer || monthly.trim() === '' ? null : parseDollarsToCents(monthly)
  const monthlyInvalid = retainer && monthly.trim() !== '' && monthlyCents === null
  const usesRate = !retainer && hasBasePay(paid)
  const usesCpm = hasCpm(paid)
  const usesShare = isShare(paid)
  const cents = !usesRate || rate.trim() === '' ? null : parseDollarsToCents(rate)
  const rateInvalid = usesRate && rate.trim() !== '' && cents === null
  const cpmCents = !usesCpm || cpm.trim() === '' ? null : parseDollarsToCents(cpm)
  const cpmInvalid = usesCpm && cpm.trim() !== '' && cpmCents === null
  const shareBps = !usesShare || share.trim() === '' ? null : parsePercentToBps(share)
  const shareInvalid = usesShare && share.trim() !== '' && shareBps === null
  const day = volume === 'one' ? 1 : volume === null ? null : atLeastOne(perDay)
  const views = highQuality === true ? parseViews(minViews) : null

  // What still stands between him and Save, in his words. Pay can be left
  // blank - it reads "not saved yet" until he knows it - but a number that
  // is not one is refused rather than guessed at.
  const missing: string[] = []
  if (name.trim() === '') missing.push('the campaign name')
  if (monthlyInvalid) missing.push('the retainer as an amount')
  if (rateInvalid) missing.push('pay per video as an amount')
  if (cpmInvalid) missing.push('the CPM as an amount')
  if (shareInvalid) missing.push('the percentage as a number')
  if (volume === null) missing.push('how many videos')
  else if (day === null) missing.push('how many a day')
  if (highQuality === true && views === null) missing.push('the minimum views')

  const chooseVolume = (next: Volume) => {
    setVolume(next)
    // Limited is the deal's own number, so it starts empty for him to type.
    setPerDay(next === 'unlimited' ? String(UNLIMITED_PER_DAY) : '')
  }

  const togglePlatform = (platform: string) => {
    setAccounts((current) =>
      current.some((a) => a.platform === platform)
        ? current.filter((a) => a.platform !== platform)
        : [...current, { platform, handle: '', email: '', password: '' }],
    )
  }

  const setAccount = (platform: string, key: 'handle' | 'email' | 'password', value: string) => {
    setAccounts((current) => current.map((a) => (a.platform === platform ? { ...a, [key]: value } : a)))
  }

  async function save() {
    if (missing.length > 0 || day === null) return
    setBusy(true)
    setError(null)
    try {
      // One transaction: a campaign with half its accounts is a state the app
      // could not tell apart from one that really has only those.
      const campaign = await data.runTransaction(async (tx) => {
        const created = await tx.createCampaign({
          name: name.trim(),
          company: null,
          default_setup: 'face',
          pay_per_video_cents: cents,
          pay_model: payModel,
          cpm_cents: cpmCents,
          share_bps: shareBps,
          monthly_pay_override_cents: monthlyCents,
          cycle_size: null,
          posts_per_week: day * 7,
          min_views: views,
          kind,
        })
        let order = 0
        // A Trybe campaign has no accounts: any picked before switching to
        // Trybe are not part of it.
        for (const draft of trybe ? [] : accounts) {
          await tx.addCampaignAccount({
            campaign_id: created.id,
            platform: draft.platform,
            handle: draft.handle.trim() === '' ? null : draft.handle.trim(),
            email: draft.email.trim() === '' ? null : draft.email.trim(),
            password: draft.password === '' ? null : draft.password,
            // Ready from the start: he posts from it the day he adds it.
            status: 'ready',
            sort_order: order++,
          })
        }
        if (ideas.trim() !== '') await saveFieldValue(tx, created.id, GENERATION_BRIEF_KEY, ideas)
        return created
      })
      void navigate(`/campaigns/${campaign.id}`)
    } catch (caught) {
      setError(plainError(caught))
      setBusy(false)
    }
  }

  const accountsAdded = accounts.some((a) => a.handle.trim() !== '')

  return (
    <section className="flex w-full flex-col gap-9">
      <ScreenHeader kicker="Campaigns" title="New campaign" />

      <Question label="Campaign name">
        {(id) => (
          <input
            id={id}
            value={name}
            onChange={(event) => setName(event.target.value)}
            autoComplete="off"
            className={`${INPUT_CLASS} w-full text-base sm:max-w-xl`}
          />
        )}
      </Question>

      <Question label="What kind of campaign?" group>
        {(id) => (
          <div role="radiogroup" aria-labelledby={id} className="grid gap-x-8 sm:grid-cols-2">
            {CAMPAIGN_KINDS.map((option, index) => (
              <ChoiceCard
                key={option.id}
                index={index}
                selected={kind === option.id}
                onSelect={() => setKind(option.id)}
                title={option.label}
              >
                <span className="meta text-state-later">{option.detail}</span>
              </ChoiceCard>
            ))}
          </div>
        )}
      </Question>

      <Question label="How do you get paid?" group>
        {(id) => (
          <>
            {retainer ? (
              <AmountBox
                label="Retainer - what a month pays"
                hint="Leave it empty if you don't know it yet."
                value={monthly}
                onChange={setMonthly}
                invalid={monthlyInvalid ? 'Enter an amount like 1000 or 1500.50.' : null}
              />
            ) : (
              <PayModelPicker
                value={payModel}
                onChange={setPickedPay}
                labelledBy={id}
                options={kind === 'base' ? BASE_PAY_MODELS : PAY_MODELS}
              />
            )}
            {usesRate ? (
              <AmountBox
                label="Pay per video"
                hint="Leave it empty if you don't know it yet."
                value={rate}
                onChange={setRate}
                invalid={rateInvalid ? 'Enter an amount like 35 or 35.50.' : null}
              />
            ) : null}
            {usesCpm ? (
              <AmountBox
                label="CPM - what 1,000 views pay"
                hint="Leave it empty if you don't know it yet."
                value={cpm}
                onChange={setCpm}
                invalid={cpmInvalid ? 'Enter an amount like 2 or 1.50.' : null}
              />
            ) : null}
            {usesShare ? (
              <AmountBox
                label={`Percent of ${shareOf(paid)}`}
                hint="Leave it empty if you don't know it yet."
                value={share}
                onChange={setShare}
                unit="%"
                invalid={shareInvalid ? 'Enter a percentage like 10 or 12.5.' : null}
              />
            ) : null}
          </>
        )}
      </Question>

      <Question label="How many videos?" group>
        {(id) => (
          <>
            <div role="radiogroup" aria-labelledby={id} className="grid gap-x-8 sm:grid-cols-3">
              {VOLUMES.map((option, index) => (
                <ChoiceCard
                  key={option.id}
                  index={index}
                  selected={volume === option.id}
                  onSelect={() => chooseVolume(option.id)}
                  title={option.title}
                />
              ))}
            </div>
            {volume === 'unlimited' || volume === 'limited' ? (
              <NumberBox
                label={volume === 'unlimited' ? 'How many a day will you do?' : 'How many a day?'}
                value={perDay}
                onChange={setPerDay}
              />
            ) : null}
          </>
        )}
      </Question>

      <Question
        label="Do you have to make high-quality videos?"
        hint="Is there a minimum number of views?"
        group
      >
        {(id) => (
          <>
            <div role="radiogroup" aria-labelledby={id} className="grid grid-cols-2 gap-x-8">
              <ChoiceCard selected={highQuality === true} onSelect={() => setHighQuality(true)} title="Yes" />
              <ChoiceCard
                index={1}
                selected={highQuality === false}
                onSelect={() => {
                  setHighQuality(false)
                  setMinViews('')
                }}
                title="No"
              />
            </div>
            {highQuality === true ? (
              <NumberBox label="Minimum views" value={minViews} onChange={setMinViews} />
            ) : null}
          </>
        )}
      </Question>

      {/* Trybe: the videos go to the brand, so no platforms and no logins. */}
      {trybe ? null : (
        <>
          <div className="flex flex-col gap-4">
            <SectionLabel>Platforms</SectionLabel>
            <div role="group" aria-label="Platforms" className="flex flex-wrap gap-2">
              {KNOWN_PLATFORMS.map((platform) => {
                const on = accounts.some((a) => a.platform === platform)
                return (
                  <button
                    key={platform}
                    type="button"
                    aria-pressed={on}
                    onClick={() => togglePlatform(platform)}
                    className={[
                      'press min-h-11 rounded-full border px-4 text-sm font-semibold transition-colors duration-200',
                      on ? 'border-brand/70 bg-brand/10 text-text' : 'border-edge text-text-dim hover:border-edge-lit hover:text-text',
                    ].join(' ')}
                  >
                    {platform}
                  </button>
                )
              })}
            </div>
          </div>

          <div className="flex flex-col gap-4">
            <SectionLabel>Accounts</SectionLabel>
            {accountsAdded ? null : <AccountsWarning />}
            {accounts.length === 0 ? (
              <p className="text-base text-text-dim">Pick a platform above and put its login here.</p>
            ) : (
              <ul className="flex flex-col">
                {accounts.map((draft) => (
                  <li key={draft.platform} className={`${CARD_CLASS} flex flex-col gap-3 py-5`}>
                    <span className="text-lg font-semibold text-text">{draft.platform}</span>
                    <div className="grid gap-3 sm:grid-cols-3">
                      <LoginBox
                        name="Username"
                        label={`${draft.platform} handle`}
                        value={draft.handle}
                        onChange={(value) => setAccount(draft.platform, 'handle', value)}
                        placeholder="@handle"
                      />
                      <LoginBox
                        name="Email"
                        label={`${draft.platform} email`}
                        value={draft.email}
                        onChange={(value) => setAccount(draft.platform, 'email', value)}
                      />
                      <LoginBox
                        name="Password"
                        label={`${draft.platform} password`}
                        value={draft.password}
                        onChange={(value) => setAccount(draft.platform, 'password', value)}
                        secret
                      />
                    </div>
                  </li>
                ))}
              </ul>
            )}
          </div>
        </>
      )}

      <Question label="Product & hook ideas" hint="Optional. Hooks get written from this.">
        {(id) => (
          <textarea
            id={id}
            value={ideas}
            onChange={(event) => setIdeas(event.target.value)}
            placeholder="What the product is, and any hooks you already have."
            className={`${INPUT_CLASS} min-h-36 w-full resize-y py-3 text-base leading-relaxed`}
          />
        )}
      </Question>

      <div className="flex flex-col gap-3 border-t border-rule pt-6">
        {error ? <p className="text-base text-state-blocked">{error}</p> : null}
        <div className="flex flex-wrap items-center gap-3">
          <Button variant="now" onClick={() => void save()} disabled={busy || missing.length > 0}>
            {busy ? 'Saving...' : 'Save campaign'}
          </Button>
          <Link to="/campaigns" className={buttonClass('ghost')}>
            Cancel
          </Link>
        </div>
        {missing.length > 0 ? <p className="meta text-state-later">Still needed: {missing.join(', ')}.</p> : null}
      </div>
    </section>
  )
}

/** A whole number of videos a day, one or more - or null. */
function atLeastOne(raw: string): number | null {
  const n = parseCount(raw)
  return n === null || n < 1 ? null : n
}

/** One question on the page: a cream label, an optional grey line under it,
 *  then the answer. `group` labels a set of choices rather than one box. */
function Question({
  label,
  hint,
  group = false,
  children,
}: {
  label: string
  hint?: string
  group?: boolean
  children: (id: string) => ReactNode
}) {
  const id = useId()
  return (
    <div className="flex flex-col gap-3">
      <div className="flex flex-col gap-1">
        {group ? (
          <p id={id} className="text-base font-semibold text-text">
            {label}
          </p>
        ) : (
          <label htmlFor={id} className="text-base font-semibold text-text">
            {label}
          </label>
        )}
        {hint ? <p className="meta text-state-later">{hint}</p> : null}
      </div>
      {children(id)}
    </div>
  )
}

/** An amount under the kind of pay: dollars, or a percentage when `unit` is
 *  "%". Empty is allowed - it reads "not saved yet" - and anything that is not
 *  a number is refused rather than guessed at. */
function AmountBox({
  label,
  hint,
  value,
  onChange,
  invalid,
  unit = '$',
}: {
  label: string
  hint: string
  value: string
  onChange: (next: string) => void
  invalid: string | null
  unit?: '$' | '%'
}) {
  const id = useId()
  return (
    <div className="settle-in flex flex-col gap-2">
      <div className="flex flex-col gap-0.5">
        <label htmlFor={id} className="text-base text-text-dim">
          {label}
        </label>
        <p className="meta text-state-later">{hint}</p>
      </div>
      <div className="relative w-44">
        <span
          aria-hidden
          className={`pointer-events-none absolute inset-y-0 flex items-center text-text-dim ${unit === '$' ? 'left-4' : 'right-4'}`}
        >
          {unit}
        </span>
        <input
          id={id}
          value={value}
          onChange={(event) => onChange(event.target.value)}
          inputMode="decimal"
          autoComplete="off"
          aria-invalid={invalid !== null}
          className={`${INPUT_CLASS} w-full text-base ${unit === '$' ? '!pl-8' : '!pr-9'} ${invalid ? '!border-state-blocked' : ''}`}
        />
      </div>
      {invalid ? (
        <p role="alert" className="meta text-state-blocked">
          {invalid}
        </p>
      ) : null}
    </div>
  )
}

function NumberBox({ label, value, onChange }: { label: string; value: string; onChange: (next: string) => void }) {
  const id = useId()
  return (
    <div className="settle-in flex flex-col gap-2">
      <label htmlFor={id} className="text-base text-text-dim">
        {label}
      </label>
      <input
        id={id}
        value={value}
        onChange={(event) => onChange(event.target.value)}
        inputMode="numeric"
        autoComplete="off"
        className={`${INPUT_CLASS} w-36 text-base`}
      />
    </div>
  )
}

function LoginBox({
  name,
  label,
  value,
  onChange,
  placeholder,
  secret = false,
}: {
  name: string
  label: string
  value: string
  onChange: (next: string) => void
  placeholder?: string
  secret?: boolean
}) {
  return (
    <label className="flex min-w-0 flex-col gap-1.5">
      <span className="label text-state-later">{name}</span>
      <input
        value={value}
        onChange={(event) => onChange(event.target.value)}
        aria-label={label}
        placeholder={placeholder}
        type={secret ? 'password' : 'text'}
        autoComplete={secret ? 'new-password' : 'off'}
        autoCapitalize="none"
        autoCorrect="off"
        spellCheck={false}
        className={`${INPUT_CLASS} w-full min-w-0 text-base`}
      />
    </label>
  )
}
