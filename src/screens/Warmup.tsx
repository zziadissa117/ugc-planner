// WARM-UP - the checklist for the accounts he picks, opened from TODAY's
// warm-up card (src/components/WarmupCard.tsx) and from a campaign's accounts.
// His request: "whenever I create an account it needs to be warmed directly
// and it could be a system implemented in the planner."
//
// Which accounts are on it is his choice and can be made again at any time
// ("Choose accounts", WarmupChooser.tsx): none is ever put here for him. With
// nothing picked, choosing is the whole page.
//
// One card per account, in the campaigns' own order. The first card with
// something waiting opens by itself; the rest stay one line tall. A step is
// one line: its circle ticks it in one tap, and the tick stays where it is -
// nothing reorders. What a step means, how to do it, where it is in the
// platform's app and its timer are behind a tap on its name ("details on
// tap"), so a day-1 account is eleven lines and not three screens.
//
// The warm-up post (day 3) is followed by a question instead of a tick: "did
// it do well?" Yes makes the account ready; No adds another warm-up post
// under it. The two answers show by themselves once the post is ticked.
//
// The steps and the days are in src/data/warmupChecklist.ts, with where they
// come from. Two things this screen must never grow:
//   - a gate. Nothing here stops a post, hides an account from POST or
//     changes what a tick earns.
//   - a "warm-up post has to hit 1,000" test. Whether one did well is his
//     answer, never a number the app checks.
//
// It is NOT the removed warm-up queue coming back (the per-account countdown
// list that held accounts off the Post tab). It is his own new request.

import { useState } from 'react'
import { Link } from 'react-router-dom'

import { CheckIcon, ChevronDownIcon, PlatformGlyph } from '../components/icons'
import { Sheet } from '../components/Sheet'
import { buttonClass } from '../components/styles'
import { Button, Card, Disclosure, ScreenHeader } from '../components/ui'
import { WarmupChooser } from '../components/WarmupChooser'
import { localToday } from '../data/local/LocalAdapter'
import {
  COUNTRIES_FIRST,
  COUNTRIES_TO_RESTRICT,
  WARMUP_DAYS,
  chooseWarmup,
  handleOf,
  loadWarmup,
  warmupToDo,
  type StepStatus,
  type WarmupAccount,
  type WarmupAnswer,
  type WarmupMarkKey,
} from '../data/warmupChecklist'
import { useData } from '../data/useData'
import { useLoaded } from '../data/useLoaded'
import { useTimers } from '../warmupTimers'

type Mark = (accountId: string, step: WarmupMarkKey, done: boolean) => Promise<void>

export function Warmup() {
  const data = useData()
  const today = localToday()
  const [state, reload] = useLoaded(() => loadWarmup(data, today), [data, today])

  const [choosing, setChoosing] = useState(false)

  if (!state) return null
  const { warming, choices } = state
  const toDo = warmupToDo(warming)
  const firstWaiting = warming.findIndex((row) => row.toDo > 0)

  const mark: Mark = async (accountId, step, done) => {
    await data.markWarmupStep({ account_id: accountId, step, done })
    await reload()
  }
  const choose = async (picked: ReadonlySet<string>) => {
    await chooseWarmup(data, choices, picked)
    await reload()
    setChoosing(false)
  }

  return (
    <section className="mx-auto flex w-full max-w-3xl flex-col gap-6">
      {warming.length > 0 ? (
        <ScreenHeader
          kicker="Warm-up"
          title={
            toDo > 0 ? (
              <span className="numeric">{toDo} to do today</span>
            ) : (
              <span className="flex items-center gap-3">
                <CheckIcon className="draw-check h-8 w-8" />
                Up to date
              </span>
            )
          }
        />
      ) : choices.length > 0 ? (
        <ScreenHeader
          kicker="Warm-up"
          title="Choose accounts"
          meta="Pick the ones to warm up. You can change this any time."
        />
      ) : (
        <ScreenHeader
          kicker="Warm-up"
          title="No accounts yet"
          meta="Add Instagram, TikTok or Facebook to a campaign, then pick it here."
        />
      )}

      {warming.length > 0 ? (
        <div className="flex flex-col gap-3">
          <div className="flex items-center justify-between gap-4">
            <p className="text-base text-text-dim">
              {warming.length} {warming.length === 1 ? 'account' : 'accounts'}
            </p>
            <Button size="small" onClick={() => setChoosing(true)}>
              Choose accounts
            </Button>
          </div>
          <ul aria-label="Accounts warming up" className="flex flex-col gap-3">
            {warming.map((row, index) => (
              <AccountCard key={row.account.id} row={row} startOpen={warming.length === 1 || index === firstWaiting} onMark={mark} />
            ))}
          </ul>
        </div>
      ) : choices.length > 0 ? (
        <WarmupChooser choices={choices} onSave={choose} />
      ) : (
        <Link to="/campaigns" className={`${buttonClass('now')} self-start`}>
          Campaigns
        </Link>
      )}

      <Stuck />

      {choosing ? (
        <Sheet title="Choose accounts" onClose={() => setChoosing(false)}>
          <WarmupChooser choices={choices} inSheet onSave={choose} />
        </Sheet>
      ) : null}
    </section>
  )
}

function AccountCard({ row, startOpen, onMark }: { row: WarmupAccount; startOpen: boolean; onMark: Mark }) {
  const { account, campaign, day, steps, toDo, ready } = row
  // Decided once, when the screen opens: a card he is working through must
  // not fold under his thumb on its last tick.
  const [open, setOpen] = useState(startOpen)
  const name = `${account.platform} ${handleOf(account.handle)}`

  return (
    <li>
      <Card className="flex flex-col px-4" role="group" aria-label={name}>
        <button
          type="button"
          aria-expanded={open}
          onClick={() => setOpen((o) => !o)}
          className="flex min-h-tap items-center gap-3 py-3 text-left"
        >
          <PlatformGlyph platform={account.platform} className="h-5 w-5 shrink-0 text-text-dim" />
          <span className="flex min-w-0 flex-1 flex-col">
            <span className="break-all text-base font-semibold text-text">{handleOf(account.handle)}</span>
            <span className="meta text-state-later">
              {campaign.name} · Day {day}
              {day > WARMUP_DAYS ? ` of ${WARMUP_DAYS}` : ''}
              {ready ? ' · Ready' : ''}
            </span>
          </span>
          <span className={`label numeric shrink-0 ${toDo > 0 ? 'text-state-now' : 'text-state-later'}`}>
            {toDo > 0 ? `${toDo} to do` : 'Up to date'}
          </span>
          <ChevronDownIcon
            className={`h-4 w-4 shrink-0 text-brand transition-transform duration-300 [transition-timing-function:var(--ease-settle)] ${open ? 'rotate-180' : ''}`}
          />
        </button>

        {open ? (
          <div className="settle-in flex flex-col border-t border-rule pb-2">
            <ul aria-label={`${name} steps`} className="flex flex-col divide-y divide-rule">
              {steps.map((status) => (
                <StepRow
                  key={status.step.key}
                  status={status}
                  minViews={campaign.min_views}
                  onMark={(key, done) => onMark(account.id, key, done)}
                />
              ))}
            </ul>
          </div>
        ) : null}
      </Card>
    </li>
  )
}

/** The ring a step's tick sits in: white is today, amber is past its day,
 *  grey is later or optional. */
const RING: Record<StepStatus['state'], string> = {
  done: 'border-transparent bg-white/[0.08] text-text-dim',
  due: 'border-state-now/70',
  late: 'border-state-waiting/80',
  later: 'border-edge',
  optional: 'border-edge',
}

function StepRow({
  status,
  minViews,
  onMark,
}: {
  status: StepStatus
  minViews: number | null
  onMark: (key: WarmupMarkKey, done: boolean) => Promise<void>
}) {
  const { step, state, byPost, check, locked } = status
  const done = state === 'done'
  const waiting = state === 'due' || state === 'late'
  const [open, setOpen] = useState(false)
  const timers = useTimers()
  const running = timers.timers.some((t) => t.kind === 'warmup')

  const answered = check?.answer === 'good' ? 'Ready' : check?.answer === 'bad' ? 'Not yet' : ''
  const trailing =
    state === 'done'
      ? byPost
        ? 'Posted'
        : answered
      : state === 'due'
        ? 'Today'
        : state === 'optional'
          ? 'Optional'
          : status.day === null
            ? 'When ready'
            : `Day ${status.day}`
  const hint =
    step.key === 'verdict' && minViews
      ? `Count how many of its videos cleared ${minViews.toLocaleString()} views. One video is not a verdict.`
      : step.hint

  const ring = (
    <span className={`flex h-6 w-6 items-center justify-center rounded-full border-2 transition-colors duration-200 ${RING[state]}`}>
      {done && check?.answer !== 'bad' ? <CheckIcon className="draw-check h-4 w-4" /> : null}
    </span>
  )

  return (
    <li className="flex flex-col">
      <div className="flex items-center">
        {check ? (
          // A question, not a tick: answered with the two buttons under it.
          <span aria-hidden className="-ml-2.5 flex h-12 w-11 shrink-0 items-center justify-center">
            {ring}
          </span>
        ) : (
          <button
            type="button"
            role="checkbox"
            aria-checked={done}
            aria-label={step.label}
            disabled={byPost || locked}
            onClick={() => void onMark(step.key as WarmupMarkKey, !done)}
            className="press -ml-2.5 flex h-12 w-11 shrink-0 items-center justify-center disabled:cursor-default"
          >
            {ring}
          </button>
        )}
        <button
          type="button"
          aria-expanded={open}
          onClick={() => setOpen((shown) => !shown)}
          className="flex min-h-12 min-w-0 flex-1 items-center gap-2.5 py-1.5 pl-0.5 text-left"
        >
          <span
            className={`min-w-0 flex-1 text-base ${
              done ? 'text-state-later' : waiting ? 'font-semibold text-text' : 'text-text-dim'
            }`}
          >
            {step.label}
          </span>
          {trailing ? (
            <span className={`label numeric shrink-0 ${state === 'due' ? 'text-state-now' : state === 'late' ? 'text-state-waiting' : 'text-state-later'}`}>
              {trailing}
            </span>
          ) : null}
          <ChevronDownIcon
            className={`h-3.5 w-3.5 shrink-0 text-state-later transition-transform duration-300 [transition-timing-function:var(--ease-settle)] ${open ? 'rotate-180' : ''}`}
          />
        </button>
      </div>

      {check && check.posted && check.answer === null ? (
        <div role="group" aria-label={step.label} className="settle-in flex flex-wrap gap-2 pb-3 pl-9">
          <button type="button" onClick={() => void onMark(`warm_good_${check.n}`, true)} className={buttonClass('now', 'small')}>
            Yes, account ready
          </button>
          <button type="button" onClick={() => void onMark(`warm_bad_${check.n}`, true)} className={buttonClass('quiet', 'small')}>
            No, do another
          </button>
        </div>
      ) : null}

      {open ? (
        <div className="settle-in flex flex-col items-start gap-1.5 pb-3 pl-9">
          <p className="meta text-text-dim">{hint}</p>
          {step.how ? (
            <ol aria-label={`How to: ${step.label}`} className="meta flex list-decimal flex-col gap-1 pl-5 text-text-dim marker:text-state-later">
              {step.how.map((line) => (
                <li key={line}>{line}</li>
              ))}
            </ol>
          ) : null}
          {step.path ? <p className="meta break-words text-state-later">{step.path}</p> : null}

          {step.countries ? (
            <p className="meta text-text-dim">
              <span className="font-semibold text-text">{COUNTRIES_TO_RESTRICT.slice(0, COUNTRIES_FIRST).join(', ')}</span>
              {`, then ${COUNTRIES_TO_RESTRICT.slice(COUNTRIES_FIRST).join(', ')}.`}
            </p>
          ) : null}

          {!done && (step.key === 'session_1' || step.key === 'session_2') && !running ? (
            <div className="flex gap-2 pt-1">
              {[15, 30].map((minutes) => (
                <button
                  key={minutes}
                  type="button"
                  aria-label={`Start a ${minutes} minute timer`}
                  onClick={() => timers.start('warmup', minutes)}
                  className={buttonClass('quiet', 'small')}
                >
                  {minutes} min timer
                </button>
              ))}
            </div>
          ) : null}

          {check?.answer ? (
            <button
              type="button"
              onClick={() => void onMark(`warm_${check.answer as WarmupAnswer}_${check.n}`, false)}
              className={`${buttonClass('quiet', 'small')} mt-1`}
            >
              Change answer
            </button>
          ) : null}

          {!done && step.key === 'verdict' ? (
            <Link to="/ideate" className={`${buttonClass('quiet', 'small')} mt-1`}>
              Open Ideate
            </Link>
          ) : null}
        </div>
      ) : null}
    </li>
  )
}

/** What to check when an account's videos sit at low views, in order, and the
 *  one case for replacing it. Folded: it is for the day something is wrong. */
function Stuck() {
  return (
    <Disclosure summary="Stuck at low views?">
      <ol className="flex list-decimal flex-col gap-2.5 pl-5 text-base text-text-dim marker:text-state-later">
        <li>Zero on every video at once: wait a day. It can be the app.</li>
        <li>Open the status screen. If something is flagged, fix it or appeal. Do not replace that account.</li>
        <li>Open the video's own analytics. A notice there is about that video, not the account.</li>
        <li>
          <span className="font-semibold text-text">Tens to low hundreds of views from non-followers is normal for a new account.</span>{' '}
          Change the first 3 seconds and try the next hook.
        </li>
        <li>Same file on another account? Re-film or re-edit it. A new caption or a speed change does not count.</li>
        <li>Wrong countries on top? Check the region and the language, or restrict countries.</li>
        <li>
          Replace the account only after 3 videos in a row at 0-5 views with a clean status, and one more try after a few
          days off.
        </li>
      </ol>
    </Disclosure>
  )
}
