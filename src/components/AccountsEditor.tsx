// Where a campaign posts, and what to log into.
//
// A platform is picked from a list rather than typed. It used to be free text
// and the result was a real campaign holding one account called "Instagram &
// Youtube" with no handle - two platforms in one row, which no handle could
// describe and which the posting grid could only render as a single line.
// Picking from a list makes that unrepresentable; a platform not on the list
// can still be typed, but one at a time.
//
// The logins are the point of this block - "all I need is to know the account
// logins" - so each is one line, readable at rest, with a copy button. It used
// to be a label over a box with a Copy pill for every value, and he found it
// "so repeated": now each line is what it is (the platform's logo and name,
// or Email, Password), the value as plain text that turns into a box only
// while it is edited, and small icons on the right, copy always in the same
// place. Most campaigns use one email and one password for every platform, so
// there are two ways to hold them:
//
//   - Same login for all: one email and one password, shown once, and each
//     platform row shows just its username.
//   - Different login per account: each row has its own email and password.
//
// Either way the login is stored on each account row, as the schema says it
// belongs to the account: "same for all" simply writes the same values to
// every row. Which way he looks at it is remembered on this device per
// campaign; until he picks, it is "same" when every account already shares
// one login (or none has one yet), "different" otherwise.
//
// Accounts are ready to post from the moment they are added: there is no
// warm-up status here any more. The column stays in the schema; a new account
// is written as ready, and nothing on this screen shows or changes it.
//
// The rarely touched per-account settings - a platform's own pay rate,
// bonus-only, remove - sit behind the three dots on each account's line.

import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState, type CSSProperties, type ReactNode } from 'react'

import { useLoaded } from '../data/useLoaded'

import type { CampaignAccount, DataAdapter } from '../data'
import { hasAccountsAdded } from '../data/accountsAdded'
import { centsToDollarsInput, parseDollarsToCents } from '../data/campaignFields'
import { loginsMatch, sharedLogin } from '../data/logins'
import { CheckIcon, CopyIcon, EyeIcon, EyeOffIcon, MoreIcon, PlatformGlyph } from './icons'
import { KNOWN_PLATFORMS } from './platforms'
import { INPUT_CLASS } from './styles'
import { Button } from './ui'

type LoginMode = 'shared' | 'separate'

const modeKey = (campaignId: string) => `ugc-planner.login-mode.${campaignId}`

function readMode(campaignId: string): LoginMode | null {
  try {
    const value = localStorage.getItem(modeKey(campaignId))
    return value === 'shared' || value === 'separate' ? value : null
  } catch {
    return null
  }
}

function writeMode(campaignId: string, mode: LoginMode) {
  try {
    localStorage.setItem(modeKey(campaignId), mode)
  } catch {
    // Not remembered: it is worked out from the logins next time.
  }
}

/** The red line that tells him to put the accounts in now. Red is "blocked":
 *  a campaign nobody can log into cannot be posted, whatever it pays. */
export function AccountsWarning() {
  return (
    <p
      role="alert"
      className="border-l-2 border-state-blocked py-1 pl-3 text-lg font-semibold leading-snug text-state-blocked"
    >
      If you're going to run a campaign, add your accounts now. Don't wait.
    </p>
  )
}

export function AccountsEditor({
  data,
  campaignId,
  onChanged,
}: {
  data: DataAdapter
  campaignId: string
  onChanged?: () => void
}) {
  const [loaded, reload] = useLoaded(() => data.listCampaignAccounts(campaignId), [campaignId, data])
  const accounts = useMemo(() => loaded ?? [], [loaded])
  const [error, setError] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)
  const [custom, setCustom] = useState('')
  const [adding, setAdding] = useState(false)
  const [picked, setPicked] = useState<LoginMode | null>(() => readMode(campaignId))
  /** Asking before one login overwrites several different ones. */
  const [confirming, setConfirming] = useState(false)

  const mode: LoginMode = picked ?? (loginsMatch(accounts) ? 'shared' : 'separate')
  const shared = sharedLogin(accounts)

  const refresh = useCallback(async () => {
    await reload()
    onChanged?.()
  }, [onChanged, reload])

  const choose = (next: LoginMode) => {
    setPicked(next)
    writeMode(campaignId, next)
  }

  const chosen = useMemo(
    () => new Set(accounts.map((a) => a.platform.toLowerCase())),
    [accounts],
  )

  const add = useCallback(
    async (platform: string) => {
      const name = platform.trim()
      if (name === '') return
      if (chosen.has(name.toLowerCase())) {
        setError(`${name} is already on this campaign.`)
        return
      }
      setBusy(true)
      setError(null)
      try {
        await data.addCampaignAccount({
          campaign_id: campaignId,
          platform: name,
          handle: null,
          // With one login for all, a new platform gets it too.
          email: mode === 'shared' && shared.email !== '' ? shared.email : null,
          password: mode === 'shared' && shared.password !== '' ? shared.password : null,
          // Ready from the start: he posts from an account the day he adds it.
          status: 'ready',
          sort_order: accounts.length,
        })
        setCustom('')
        await refresh()
      } catch (caught) {
        setError(caught instanceof Error ? caught.message : String(caught))
      } finally {
        setBusy(false)
      }
    },
    [accounts.length, campaignId, chosen, data, mode, refresh, shared.email, shared.password],
  )

  const patch = useCallback(
    async (id: string, change: Partial<CampaignAccount>) => {
      await data.updateCampaignAccount(id, change)
      await refresh()
    },
    [data, refresh],
  )

  /** One value written to every account that does not already hold it. */
  const setForAll = useCallback(
    async (key: 'email' | 'password', value: string) => {
      const next = value.trim() === '' ? null : value
      for (const account of accounts) {
        if ((account[key] ?? null) !== next) await data.updateCampaignAccount(account.id, { [key]: next })
      }
      await refresh()
    },
    [accounts, data, refresh],
  )

  const applyOneLogin = async () => {
    for (const account of accounts) {
      if ((account.email ?? '') !== shared.email || (account.password ?? '') !== shared.password) {
        await data.updateCampaignAccount(account.id, {
          email: shared.email === '' ? null : shared.email,
          password: shared.password === '' ? null : shared.password,
        })
      }
    }
    setConfirming(false)
    choose('shared')
    await refresh()
  }

  return (
    <div className="flex flex-col gap-4">
      <div className="flex items-center gap-3">
        <h2 className="kicker shrink-0">Accounts</h2>
        <span aria-hidden className="h-px flex-1 bg-rule" />
        <Button
          variant={adding ? 'now' : 'quiet'}
          size="small"
          onClick={() => setAdding((open) => !open)}
          aria-expanded={adding}
        >
          {adding ? 'Done' : 'Add'}
        </Button>
      </div>

      {loaded !== null && !hasAccountsAdded(accounts, campaignId) ? <AccountsWarning /> : null}

      {adding ? (
        <div className="settle-in flex flex-col gap-3 pb-2">
          <div className="flex flex-wrap gap-2">
            {KNOWN_PLATFORMS.map((name) => {
              const already = chosen.has(name.toLowerCase())
              return (
                <button
                  key={name}
                  type="button"
                  disabled={busy || already}
                  onClick={() => void add(name)}
                  aria-pressed={already}
                  className={[
                    'press min-h-11 rounded-full border px-4 text-sm font-semibold transition-colors duration-200',
                    already
                      ? 'border-state-posted/50 bg-state-posted/10 text-state-posted'
                      : 'border-edge text-text hover:border-edge-lit',
                  ].join(' ')}
                >
                  {already ? `${name} ✓` : name}
                </button>
              )
            })}
          </div>
          <div className="flex gap-2">
            <input
              value={custom}
              onChange={(event) => setCustom(event.target.value)}
              aria-label="Other platform"
              placeholder="Other platform"
              className={`${INPUT_CLASS} min-w-0 flex-1 text-base`}
            />
            <Button onClick={() => void add(custom)} disabled={busy || custom.trim() === ''}>
              Add
            </Button>
          </div>
          {error ? <p className="text-sm text-state-blocked">{error}</p> : null}
        </div>
      ) : null}

      {accounts.length === 0 ? null : (
        <>
          {/* Which way the logins are held: one small switch, one side on. */}
          <div className="flex flex-wrap items-center gap-3">
            <span className="text-sm text-state-later">Login</span>
            <div role="group" aria-label="Login" className="inline-flex rounded-full border border-edge p-0.5">
              <ModeButton
                on={mode === 'shared'}
                label="Same login for all accounts"
                onClick={() => (loginsMatch(accounts) ? choose('shared') : setConfirming(true))}
              >
                Same for all
              </ModeButton>
              <ModeButton
                on={mode === 'separate'}
                label="Different login per account"
                onClick={() => {
                  setConfirming(false)
                  choose('separate')
                }}
              >
                One per account
              </ModeButton>
            </div>
          </div>

          {confirming ? (
            <div className="settle-in flex flex-col gap-2 border-l-2 border-state-waiting pl-3">
              <p className="text-base text-text">
                These accounts have different logins. Use the {shared.from?.platform ?? 'first'} login
                {shared.email ? ` (${shared.email})` : ''} for every account?
              </p>
              <div className="flex flex-wrap gap-2">
                <Button variant="waiting" size="small" onClick={() => void applyOneLogin()}>
                  Use it for all
                </Button>
                <Button size="small" onClick={() => setConfirming(false)}>
                  Keep them different
                </Button>
              </div>
            </div>
          ) : null}

          {/* One list: the login once, when it is shared, then one line per
              account. */}
          <ul className="flex flex-col divide-y divide-rule border-y border-rule sm:max-w-2xl">
            {mode === 'shared' ? (
              <li className="py-1.5">
                <LoginLine
                  key={`email-${shared.email}`}
                  name="Email"
                  value={shared.email}
                  label="Email for all accounts"
                  placeholder="add the email"
                  onCommit={(next) => void setForAll('email', next)}
                />
                <LoginLine
                  key={`password-${shared.password}`}
                  name="Password"
                  value={shared.password}
                  label="Password for all accounts"
                  placeholder="add the password"
                  secret
                  onCommit={(next) => void setForAll('password', next)}
                />
              </li>
            ) : null}
            {accounts.map((account) => (
              <li key={account.id} className="min-w-0 py-1.5">
                <AccountRow account={account} separate={mode === 'separate'} onPatch={patch} />
              </li>
            ))}
          </ul>
        </>
      )}
    </div>
  )
}

/** One side of the login switch. Its full name is what a screen reader hears;
 *  the words on it are short so the switch stays one small line. */
function ModeButton({ on, label, onClick, children }: { on: boolean; label: string; onClick: () => void; children: string }) {
  return (
    <button
      type="button"
      aria-pressed={on}
      aria-label={label}
      onClick={onClick}
      className={[
        'press min-h-9 rounded-full px-3.5 text-sm font-semibold transition-colors duration-200',
        on ? 'bg-brand/15 text-text' : 'text-state-later hover:text-text',
      ].join(' ')}
    >
      {children}
    </button>
  )
}

/** Whether this browser can hide the characters of a plain text box.
 *
 *  A password has to be masked and still show every character it holds, and an
 *  <input> cannot do both: it is one line, so a long value is cut off at the
 *  edge of the box and only the part in view is ever visible. A textarea wraps,
 *  and `-webkit-text-security` masks it. Where that is not supported the box
 *  falls back to a real password input rather than showing the secret. */
const CAN_MASK_TEXT =
  typeof CSS !== 'undefined' &&
  typeof CSS.supports === 'function' &&
  CSS.supports('-webkit-text-security', 'disc')

/** A value that reads as plain text and turns into a box only while it is
 *  edited (or under the pointer, to say it can be). */
const FIELD_CLASS =
  'block w-full min-h-11 rounded-lg border border-transparent bg-transparent px-1.5 text-[15px] text-text sm:px-2 sm:text-base placeholder:text-state-later/80 transition-[border-color,background-color,box-shadow] duration-200 hover:border-edge focus:border-brand focus:bg-[#0f1116] focus:outline-none focus:ring-4 focus:ring-[#6585F5]/20'

/** A one-value box that grows to hold everything in it.
 *
 *  A handle or an email longer than the box used to be clipped, and the only
 *  way to read the rest was to tap in and scroll along it - "i can only see
 *  the full username when i click on it". This wraps instead, so the whole
 *  value is on screen at rest, in the same place as the input it replaces.
 *  Enter saves rather than adding a line, because none of these values has
 *  one. */
function GrowingBox({
  value,
  onCommit,
  label,
  placeholder,
  className,
  mask,
  autoComplete,
}: {
  value: string
  onCommit: (next: string) => void
  label: string
  placeholder: string
  className: string
  /** Hide the characters (only when CAN_MASK_TEXT). */
  mask?: boolean
  autoComplete?: string
}) {
  const ref = useRef<HTMLTextAreaElement>(null)

  const fit = useCallback(() => {
    const el = ref.current
    if (!el) return
    el.style.height = 'auto'
    // 0 in a layout-less environment; leave the height alone rather than
    // collapsing the box.
    if (el.scrollHeight > 0) el.style.height = `${el.scrollHeight}px`
  }, [])

  useLayoutEffect(fit, [fit, value])
  useEffect(() => {
    window.addEventListener('resize', fit)
    return () => window.removeEventListener('resize', fit)
  }, [fit])

  return (
    <textarea
      ref={ref}
      rows={1}
      defaultValue={value}
      onInput={fit}
      onBlur={(event) => onCommit(event.target.value)}
      onKeyDown={(event) => {
        if (event.key === 'Enter') {
          event.preventDefault()
          event.currentTarget.blur()
        }
      }}
      aria-label={label}
      placeholder={placeholder}
      autoComplete={autoComplete}
      autoCapitalize="none"
      autoCorrect="off"
      spellCheck={false}
      style={mask ? ({ WebkitTextSecurity: 'disc' } as CSSProperties) : undefined}
      className={`${className} resize-none overflow-hidden py-2.5 leading-snug [overflow-wrap:anywhere]`}
    />
  )
}

const ICON_BUTTON =
  'press flex size-9 shrink-0 items-center justify-center rounded-full sm:size-10 text-state-later transition-colors duration-200 hover:bg-white/[0.05] hover:text-text disabled:opacity-30 disabled:hover:bg-transparent disabled:hover:text-state-later'

/** Copies one saved value: an icon, a tick for a moment once it is copied,
 *  and nothing to do for an empty one. */
function CopyButton({ value, label }: { value: string; label: string }) {
  const [copied, setCopied] = useState(false)
  useEffect(() => {
    if (!copied) return
    const timer = window.setTimeout(() => setCopied(false), 1500)
    return () => window.clearTimeout(timer)
  }, [copied])
  return (
    <button
      type="button"
      aria-label={label}
      disabled={value === ''}
      onClick={() => {
        void navigator.clipboard
          ?.writeText(value)
          .then(() => setCopied(true))
          .catch(() => {})
      }}
      className={ICON_BUTTON}
    >
      {copied ? (
        <>
          <CheckIcon className="h-5 w-5 text-state-posted" strokeWidth={2} />
          <span role="status" className="sr-only">
            Copied
          </span>
        </>
      ) : (
        <CopyIcon className="h-[18px] w-[18px]" />
      )}
    </button>
  )
}

/** Holds a line's last place on the right when it has no button there, so
 *  every copy button sits in one column. */
const NO_BUTTON = <span aria-hidden className="size-9 shrink-0 sm:size-10" />

/** One line: what it is, the value, its copy button, and one more place on
 *  the right - Show for a secret, or what the line passes in (an account's
 *  three dots). The name column only has a least width, never a fixed one,
 *  so a platform's name is never cut. */
function LoginLine({
  name,
  icon,
  sub = false,
  value,
  label,
  placeholder,
  secret = false,
  end,
  onCommit,
}: {
  name: string
  /** The platform's logo, before its name. */
  icon?: ReactNode
  /** Under an account's own line: set in, so it reads as that account's. */
  sub?: boolean
  value: string
  label: string
  placeholder: string
  secret?: boolean
  end?: ReactNode
  onCommit: (next: string) => void
}) {
  const [show, setShow] = useState(false)
  return (
    <div className="flex min-w-0 items-center gap-2">
      <span
        className={`flex min-w-[6.25rem] shrink-0 items-center gap-1.5 break-words text-sm sm:min-w-[6.5rem] sm:gap-2 ${sub ? 'pl-6 text-state-later' : 'font-semibold text-text-dim'}`}
      >
        {icon}
        {name}
      </span>
      <div className="min-w-0 flex-1">
        {secret && !CAN_MASK_TEXT ? (
          <input
            defaultValue={value}
            onBlur={(event) => onCommit(event.target.value)}
            onKeyDown={(event) => {
              if (event.key === 'Enter') event.currentTarget.blur()
            }}
            type={show ? 'text' : 'password'}
            aria-label={label}
            placeholder={placeholder}
            autoComplete="new-password"
            className={FIELD_CLASS}
          />
        ) : (
          <GrowingBox
            value={value}
            onCommit={onCommit}
            label={label}
            placeholder={placeholder}
            autoComplete={secret ? 'new-password' : 'off'}
            mask={secret && !show}
            className={FIELD_CLASS}
          />
        )}
      </div>
      {/* Side by side with no gap, so the value keeps the room on a phone. */}
      <div className="flex shrink-0">
      <CopyButton value={value} label={`Copy ${label.toLowerCase()}`} />
      {secret ? (
        <button
          type="button"
          onClick={() => setShow((current) => !current)}
          aria-label={show ? 'Hide password' : 'Show password'}
          className={ICON_BUTTON}
        >
          {show ? <EyeOffIcon className="h-5 w-5" /> : <EyeIcon className="h-5 w-5" />}
        </button>
      ) : (
        (end ?? NO_BUTTON)
      )}
      </div>
    </div>
  )
}

/** What one post on this platform pays, when it differs from the campaign's
 *  rate. Blank means it has no rate of its own and the campaign's applies -
 *  never a guess. Setting one makes the campaign pay each platform separately
 *  (see paysPerPlatform in data/earnings.ts), so the box says so. */
function PlatformRate({
  account,
  onPatch,
}: {
  account: CampaignAccount
  onPatch: (id: string, change: Partial<CampaignAccount>) => Promise<void>
}) {
  const [invalid, setInvalid] = useState(false)

  return (
    <label className="flex flex-wrap items-center gap-2">
      <span className="label text-state-later">Pays per post</span>
      <input
        key={account.pay_per_post_cents ?? 'none'}
        defaultValue={account.pay_per_post_cents == null ? '' : centsToDollarsInput(account.pay_per_post_cents)}
        onBlur={(event) => {
          const raw = event.target.value.trim()
          if (raw === '') {
            setInvalid(false)
            if (account.pay_per_post_cents != null) void onPatch(account.id, { pay_per_post_cents: null })
            return
          }
          const cents = parseDollarsToCents(raw)
          if (cents === null) {
            setInvalid(true)
            return
          }
          setInvalid(false)
          if (cents !== account.pay_per_post_cents) void onPatch(account.id, { pay_per_post_cents: cents })
        }}
        onKeyDown={(event) => {
          if (event.key === 'Enter') event.currentTarget.blur()
        }}
        inputMode="decimal"
        autoComplete="off"
        aria-label={`${account.platform} pay per post`}
        aria-invalid={invalid}
        placeholder="campaign rate"
        className={`${INPUT_CLASS} !min-h-11 w-36 text-sm ${invalid ? '!border-state-blocked' : ''}`}
      />
      {invalid ? (
        <span role="alert" className="meta basis-full text-state-blocked">
          Enter an amount like 16 or 16.50 - nothing was saved.
        </span>
      ) : null}
    </label>
  )
}

/** One platform: its logo and name, its username, and - when each account has
 *  its own login - its email and password set in under it. The password is
 *  masked until asked for: it is looked up in front of whoever is in the room. */
function AccountRow({
  account,
  separate,
  onPatch,
}: {
  account: CampaignAccount
  /** Each account has its own email and password on this campaign. */
  separate: boolean
  onPatch: (id: string, change: Partial<CampaignAccount>) => Promise<void>
}) {
  const [more, setMore] = useState(false)

  // Only a real change is written. Tapping into a box and out used to save
  // the row as it was - and, since the box keeps what it showed when it was
  // drawn, a handle changed on the phone since was written back over.
  const field = (key: 'handle' | 'email' | 'password', value: string) => {
    const next = value.trim() === '' ? null : value
    if ((account[key] ?? null) === next) return
    void onPatch(account.id, { [key]: next })
  }

  return (
    <div className="flex flex-col">
      {/* Each box keyed on its own saved value, so one that arrived from
          another device re-seeds the box instead of the box keeping the old
          one - and saving the handle leaves the email box he is typing in
          alone. */}
      <LoginLine
        key={`handle-${account.handle ?? ''}`}
        name={account.platform}
        icon={<PlatformGlyph platform={account.platform} className="h-4 w-4 shrink-0 text-state-later" />}
        value={account.handle ?? ''}
        label={`${account.platform} handle`}
        placeholder="add the username"
        onCommit={(next) => field('handle', next)}
        end={
          <button
            type="button"
            onClick={() => setMore((open) => !open)}
            aria-expanded={more}
            aria-label={`More for ${account.platform}`}
            className={`${ICON_BUTTON} ${more ? 'bg-brand/15 text-text' : ''}`}
          >
            <MoreIcon className="h-5 w-5" />
          </button>
        }
      />
      {separate ? (
        <>
          <LoginLine
            key={`email-${account.email ?? ''}`}
            name="Email"
            sub
            value={account.email ?? ''}
            label={`${account.platform} email`}
            placeholder="add the email"
            onCommit={(next) => field('email', next)}
          />
          <LoginLine
            key={`password-${account.password ?? ''}`}
            name="Password"
            sub
            value={account.password ?? ''}
            label={`${account.platform} password`}
            placeholder="add the password"
            secret
            onCommit={(next) => field('password', next)}
          />
        </>
      ) : null}

      {more ? (
        <div className="settle-in flex flex-wrap items-center gap-3 pb-2 pl-6 pt-1">
          <PlatformRate account={account} onPatch={onPatch} />
          {/* Paid only through view-milestone bonuses: its ticks on the Post
              screen earn nothing and are never owed. */}
          <button
            type="button"
            onClick={() => void onPatch(account.id, { bonus_only: !account.bonus_only })}
            aria-pressed={account.bonus_only}
            className={[
              'press min-h-10 rounded-full border px-4 text-sm font-semibold transition-colors duration-200',
              account.bonus_only ? 'border-brand/70 bg-brand/10 text-text' : 'border-edge text-state-later hover:text-text',
            ].join(' ')}
          >
            Bonus only
          </button>
          <Button
            variant="ghost"
            size="small"
            className="ml-auto"
            onClick={() => void onPatch(account.id, { is_active: false })}
          >
            Remove
          </Button>
        </div>
      ) : null}
    </div>
  )
}
