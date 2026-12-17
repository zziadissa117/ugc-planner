import { useCallback, useEffect, useState } from 'react'
import { Link, useLocation } from 'react-router-dom'

import { ChevronRightIcon, CopyIcon, UploadIcon } from '../components/icons'
import { Button, Disclosure, ScreenHeader } from '../components/ui'
import { SignInForm } from '../components/SignInForm'
import { CARD_CLASS, INPUT_CLASS } from '../components/styles'
import { EXPORT_REMINDER_DAYS } from '../data'
import { useData } from '../data/useData'
import { postMoneyShown, setPostMoneyShown } from '../postMoney'
import { postOneBox, setPostOneBox } from '../postOneBox'
import { MAX_ATTEMPTS, useAuth } from '../sync'
import { AiKeys, PostizKey } from './AiKeys'
import { InviteLinks } from './InviteLinks'
type Status =
  | { kind: 'idle' }
  | { kind: 'busy' }
  | { kind: 'ok'; message: string }
  | { kind: 'error'; message: string }


/** Export and import of all state as JSON.
 *
 *  Deliberately a textarea and a copy button rather than a file download:
 *  browsers block downloads in some contexts - an installed PWA among them -
 *  and this is the backup of record. Text he can select and paste always
 *  works. */
export function Settings() {
  const data = useData()
  const [json, setJson] = useState('')
  const [status, setStatus] = useState<Status>({ kind: 'idle' })
  const [exportIsStale, setExportIsStale] = useState(false)

  useEffect(() => {
    let cancelled = false
    void data.getUserSettings().then((settings) => {
      if (cancelled) return
      if (settings.last_export_at === null) return
      const ageMs = Date.now() - Date.parse(settings.last_export_at)
      setExportIsStale(ageMs > EXPORT_REMINDER_DAYS * 24 * 60 * 60 * 1000)
    })
    return () => {
      cancelled = true
    }
  }, [data])

  const handleExport = useCallback(async () => {
    setStatus({ kind: 'busy' })
    try {
      const snapshot = await data.exportAll()
      setJson(JSON.stringify(snapshot, null, 2))
      await data.updateUserSettings({ last_export_at: new Date().toISOString() })
      setExportIsStale(false)
      setStatus({ kind: 'ok', message: 'Exported. Copy it somewhere safe.' })
    } catch (error) {
      setStatus({ kind: 'error', message: describe(error) })
    }
  }, [data])

  const handleCopy = useCallback(async () => {
    try {
      await navigator.clipboard.writeText(json)
      setStatus({ kind: 'ok', message: 'Copied.' })
    } catch {
      // Clipboard access is refused in plenty of contexts. The text is already
      // on screen and selectable, so this is a nudge, not a failure.
      setStatus({ kind: 'error', message: 'Could not copy. Select the text and copy it by hand.' })
    }
  }, [json])

  const handleImport = useCallback(async () => {
    setStatus({ kind: 'busy' })
    try {
      const parsed: unknown = JSON.parse(json)
      const result = await data.importAll(parsed)
      const total = Object.values(result.counts).reduce((sum, n) => sum + n, 0)
      setStatus({ kind: 'ok', message: `Imported ${total} rows. Everything else was replaced.` })
    } catch (error) {
      setStatus({ kind: 'error', message: describe(error) })
    }
  }, [data, json])

  return (
    <section className="flex w-full flex-col gap-8">
      <ScreenHeader kicker="Setup" title="Your account and your week" />

      {exportIsStale ? (
        <p className="border-l-2 border-state-waiting pl-3 text-base text-state-waiting">
          Your last export is more than {EXPORT_REMINDER_DAYS} days old.
        </p>
      ) : null}

      {/* Everything here is set once and folded. */}
      <div className="flex flex-col">
        <AccountAndKeys />

        <InviteLinks />

        <Link
          to="/start"
          className={`${CARD_CLASS} press group flex min-h-tap items-center justify-between gap-3 text-base font-semibold text-text transition-colors duration-200 hover:border-edge-lit`}
        >
          <span>Edit my recording week</span>
          <span className="flex items-center gap-2 text-state-later">
            <span className="meta font-normal">days, times, hours</span>
            <ChevronRightIcon className="h-4 w-4 text-brand transition-transform duration-200 group-hover:translate-x-0.5" />
          </span>
        </Link>

        <PostMoney />
        <PostOneBox />

        <Disclosure summary="Backup" trailing="Export / import">
          <div className="flex flex-col gap-3 pt-1">
            <div className="grid grid-cols-2 gap-3 sm:max-w-md">
              <Button onClick={() => void handleExport()}>
                <UploadIcon className="h-5 w-5" />
                Export
              </Button>
              <Button onClick={() => void handleCopy()} disabled={json === ''}>
                <CopyIcon className="h-5 w-5" />
                Copy
              </Button>
            </div>

            <textarea
              value={json}
              onChange={(event) => setJson(event.target.value)}
              spellCheck={false}
              placeholder="Export puts your backup here. Or paste one in and import it."
              className={`${INPUT_CLASS} h-32 w-full resize-y py-3 font-mono text-xs`}
            />

            <Button variant="waiting" onClick={() => void handleImport()} disabled={json === ''} className="sm:max-w-md">
              Import - replaces everything
            </Button>

            {status.kind === 'ok' ? <p className="text-base text-state-posted">{status.message}</p> : null}
            {status.kind === 'error' ? <p className="text-base text-state-blocked">{status.message}</p> : null}
            {status.kind === 'busy' ? <p className="text-base text-state-later">Working...</p> : null}
          </div>
        </Disclosure>
      </div>
    </section>
  )
}

/** Money on POST, on or off. */
function PostMoney() {
  const [shown, setShown] = useState(postMoneyShown)
  return (
    <DeviceSwitch
      label="Show money on POST"
      on={shown}
      onChange={(next) => {
        setPostMoneyShown(next)
        setShown(next)
      }}
    />
  )
}

/** One box per video on POST, with its platforms' logos - on by itself for
 *  a Postiz key (src/postOneBox.ts), and here for anyone who wants the other
 *  way, like ticking each platform when a post failed on one. */
function PostOneBox() {
  const [on, setOn] = useState(postOneBox)
  return (
    <DeviceSwitch
      label="One box per video on POST"
      hint="For Postiz: one tap ticks every platform."
      on={on}
      onChange={(next) => {
        setPostOneBox(next)
        setOn(next)
      }}
    />
  )
}

/** A choice kept on this device. The whole row is the switch. Blue when on:
 *  it is picked, which is the brand's job and no state. */
function DeviceSwitch({ label, hint, on, onChange }: { label: string; hint?: string; on: boolean; onChange: (on: boolean) => void }) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={on}
      aria-label={label}
      onClick={() => onChange(!on)}
      className={`${CARD_CLASS} press flex min-h-tap items-center justify-between gap-3 text-left text-base font-semibold text-text transition-colors duration-200 hover:border-edge-lit`}
    >
      <span className="flex min-w-0 flex-col gap-0.5">
        <span>{label}</span>
        {hint ? <span className="meta font-normal text-state-later">{hint}</span> : null}
      </span>
      <span className="flex shrink-0 items-center gap-3 text-state-later">
        <span className="meta font-normal">this device</span>
        <span
          aria-hidden
          className={`flex h-7 w-12 shrink-0 items-center rounded-full border p-0.5 transition-colors duration-200 ${on ? 'border-brand/50 bg-brand' : 'border-edge-lit bg-white/[0.05]'}`}
        >
          <span
            className={`size-[1.375rem] rounded-full transition-[transform,background-color] duration-300 [transition-timing-function:var(--ease-settle)] ${on ? 'translate-x-5 bg-ink' : 'translate-x-0 bg-state-later'}`}
          />
        </span>
      </span>
    </button>
  )
}

/** Account, AI key and Postiz key, set once and then not needed day to day:
 *  folded, with who is signed in on the fold. Open when nobody is signed in,
 *  since that is the one time it needs doing, and when IDEATE sent him here
 *  to add his Postiz key (/settings#postiz). */
function AccountAndKeys() {
  const auth = useAuth()
  const { hash } = useLocation()
  const toPostiz = hash === '#postiz'
  useEffect(() => {
    if (toPostiz) document.getElementById('postiz')?.scrollIntoView?.({ block: 'start' })
  }, [toPostiz])
  if (!auth.configured) return null
  return (
    <Disclosure
      summary="Account and keys"
      trailing={auth.email ?? 'Not signed in'}
      open={auth.email && !toPostiz ? undefined : true}
    >
      <div className="flex flex-col gap-6">
        <Account />
        <AiKeys />
        <PostizKey />
      </div>
    </Disclosure>
  )
}

function describe(error: unknown): string {
  return error instanceof Error ? error.message : String(error)
}

/** What this device has not told the server yet. Silent unless there is
 *  something: a queue that quietly stopped moving once kept a month of work
 *  on one laptop, and nothing on screen said so. A write the server has
 *  refused for good shows its reason in red, in the server's own words. */
function Unsent() {
  const data = useData()
  const [queue, setQueue] = useState<{ waiting: number; stuck: number; reason: string | null }>()

  useEffect(() => {
    let cancelled = false
    const load = () =>
      void data.listPendingWrites().then((writes) => {
        if (cancelled) return
        const stuck = writes.filter((w) => w.attempts >= MAX_ATTEMPTS)
        setQueue({
          waiting: writes.length - stuck.length,
          stuck: stuck.length,
          reason: stuck[0]?.last_error ?? null,
        })
      })
    load()
    const timer = window.setInterval(load, 10_000)
    return () => {
      cancelled = true
      window.clearInterval(timer)
    }
  }, [data])

  if (!queue || (queue.waiting === 0 && queue.stuck === 0)) return null
  return (
    <div className="flex flex-col gap-1 text-base">
      {queue.waiting > 0 && (
        <p className="text-state-later">
          {queue.waiting} {queue.waiting === 1 ? 'change' : 'changes'} on this device not on the server yet.
        </p>
      )}
      {queue.stuck > 0 && (
        <p className="text-state-blocked">
          {queue.stuck} {queue.stuck === 1 ? 'change' : 'changes'} the server refused
          {queue.reason ? `: ${queue.reason}` : '.'} They stay here, kept, until it is fixed.
        </p>
      )}
    </div>
  )
}

/** Sign-in, and the only place in the app that ever calls it.
 *
 *  Nothing here is required - the app is local-first and works completely
 *  signed out. An account exists only to sync across devices and to reach
 *  the AI parser, which spends money per call and therefore refuses
 *  anonymous requests (docs/EDGE_FUNCTION.md). Magic-link rather than a
 *  password: nothing to type on a phone beyond an email address, and nothing
 *  to forget. */
function Account() {
  const auth = useAuth()

  if (!auth.configured) return null

  if (auth.email) {
    return (
      <div className="flex flex-col gap-3">
        <p className="text-base text-text-dim">
          Signed in as <span className="text-text">{auth.email}</span>.
        </p>
        <Unsent />
        <Button onClick={() => void auth.signOut()} className="self-start">
          Sign out
        </Button>
      </div>
    )
  }

  return (
    <div className="flex flex-col gap-3">
      <p className="text-base text-text-dim">
        Sign in to keep your planner on every device you use. Everything works signed out too.
      </p>
      <SignInForm auth={auth} />
    </div>
  )
}
