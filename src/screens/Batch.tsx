// THE BATCH - "days that I batch posts for the week": how many videos each
// campaign needs for the days he records for, then a tracker for all of them.
// Opened from TODAY's batch line (src/components/BatchLine.tsx).
//
// Two states, one screen:
//   - No batch open: set the rules. The days (today or tomorrow, to the day he
//     taps - a week by default) and a number per campaign, already worked out
//     from what it owes (src/data/batch.ts). He can type over any of them; 0
//     leaves a campaign out. One button starts it.
//   - A batch open: one list that never moves. Each campaign has its filmed
//     and edited counts with a +1 for each - he asked for "+1 after every
//     video, or both" - and "More" for a whole amount at once ("finished
//     filming 28", or 12 when he stopped part way) and for changing its
//     number. Filmed then edited; edited is done. One Undo takes back his
//     latest press, one at a time.
//
// It never ticks a POST box and never reads the cutter: POST is his own tap,
// and Going out on TODAY already shows the cutter's side.

import { useRef, useState } from 'react'

import { CheckIcon, PlusIcon } from '../components/icons'
import { buttonClass, INPUT_CLASS, TILE_CLASS } from '../components/styles'
import { Card, Disclosure, ScreenHeader } from '../components/ui'
import {
  batchRows,
  batchTotals,
  daysIn,
  lastPress,
  latestBatch,
  openBatch,
  planRows,
  tallies,
  type BatchRow,
} from '../data/batch'
import { addDays, campaignsInOrder } from '../data/ideate'
import { localToday } from '../data/local/LocalAdapter'
import type { Batch as BatchRowType, BatchMark, BatchStage, Campaign, CampaignAccount } from '../data/schema'
import { useData } from '../data/useData'
import { useLoaded } from '../data/useLoaded'
import { useIsOwner } from '../sync/owner'

/** "Mon, Nov 30", in his own locale. */
function dayName(day: string): string {
  return new Date(`${day}T12:00:00`).toLocaleDateString([], { weekday: 'short', day: 'numeric', month: 'short' })
}

/** "Mon". */
function weekdayOf(day: string): string {
  return new Date(`${day}T12:00:00`).toLocaleDateString([], { weekday: 'short' })
}

function span(first: string, last: string): string {
  const days = daysIn(first, last)
  return `${dayName(first)} – ${dayName(last)} · ${days} ${days === 1 ? 'day' : 'days'}`
}

/** A typed number, or null while the box is empty or not a whole number. */
function parseCount(raw: string): number | null {
  const trimmed = raw.trim()
  if (!/^\d{1,4}$/.test(trimmed)) return null
  return Number(trimmed)
}

export function Batch() {
  const data = useData()
  const isOwner = useIsOwner()
  const today = localToday()

  const [state, reload] = useLoaded(async () => {
    const [batches, campaigns, accounts] = await Promise.all([data.listBatches(), data.listCampaigns(), data.listCampaignAccounts()])
    const open = openBatch(batches, today)
    const last = latestBatch(batches.filter((b) => b.id !== open?.id))
    const [marks, lastMarks] = await Promise.all([
      open ? data.listBatchMarks(open.id) : Promise.resolve([]),
      last ? data.listBatchMarks(last.id) : Promise.resolve([]),
    ])
    return { open, campaigns, accounts, marks, lastMarks }
  }, [data, today])

  if (!state) return null

  return state.open ? (
    <Tracker batch={state.open} marks={state.marks} campaigns={state.campaigns} accounts={state.accounts} reload={reload} />
  ) : (
    <Setup
      today={today}
      campaigns={state.campaigns}
      accounts={state.accounts}
      lastMarks={state.lastMarks}
      isOwner={isOwner}
      reload={reload}
    />
  )
}

// --- Setting the rules ---------------------------------------------------------

function Setup({
  today,
  campaigns,
  accounts,
  lastMarks,
  isOwner,
  reload,
}: {
  today: string
  campaigns: Campaign[]
  accounts: CampaignAccount[]
  lastMarks: BatchMark[]
  isOwner: boolean
  reload: () => Promise<void>
}) {
  const data = useData()
  const [startsTomorrow, setStartsTomorrow] = useState(false)
  // How many days after the first one it ends: a week by default.
  const [length, setLength] = useState(7)
  const [typed, setTyped] = useState<Record<string, string>>({})
  const [starting, setStarting] = useState(false)

  const firstDay = startsTomorrow ? addDays(today, 1) : today
  const lastDay = addDays(firstDay, length - 1)
  // What he films first, in recording order; the ones left out at the bottom.
  const rows = planRows({ campaigns, accounts, firstDay, lastDay, lastBatchMarks: lastMarks, isOwner }).sort(
    (a, b) => Number(a.leftOut !== null) - Number(b.leftOut !== null),
  )
  const valueOf = (id: string, fallback: number) => (typed[id] === undefined ? fallback : (parseCount(typed[id]) ?? 0))
  const plan = rows.map((row) => ({ campaign_id: row.campaign.id, videos: valueOf(row.campaign.id, row.videos) }))
  const total = plan.reduce((sum, row) => sum + row.videos, 0)

  const start = async () => {
    if (starting || total === 0) return
    setStarting(true)
    try {
      await data.startBatch({ first_day: firstDay, last_day: lastDay, plan })
      await reload()
    } finally {
      setStarting(false)
    }
  }

  return (
    <section className="flex w-full flex-col gap-7">
      <ScreenHeader kicker="Batch" title="Plan the batch" meta={span(firstDay, lastDay)} />

      <div className="flex flex-col gap-3">
        <p className="kicker">Starts</p>
        <div role="radiogroup" aria-label="Starts" className="flex gap-2">
          {[false, true].map((tomorrow) => (
            <button
              key={String(tomorrow)}
              type="button"
              role="radio"
              aria-checked={startsTomorrow === tomorrow}
              onClick={() => setStartsTomorrow(tomorrow)}
              className={chip(startsTomorrow === tomorrow)}
            >
              {tomorrow ? 'Tomorrow' : 'Today'}
            </button>
          ))}
        </div>

        <p className="kicker mt-2">Done by</p>
        <div role="radiogroup" aria-label="Done by" className="grid grid-cols-7 gap-1.5">
          {Array.from({ length: 7 }, (_, i) => {
            const day = addDays(firstDay, i)
            const on = length === i + 1
            return (
              <button
                key={day}
                type="button"
                role="radio"
                aria-checked={on}
                aria-label={dayName(day)}
                onClick={() => setLength(i + 1)}
                className={`${chip(on)} flex-col !gap-0 !px-0 py-1.5`}
              >
                <span className="text-xs font-medium opacity-70">{weekdayOf(day)}</span>
                <span className="numeric text-base">{Number(day.slice(8))}</span>
              </button>
            )
          })}
        </div>
      </div>

      <div className="flex flex-col gap-3">
        <p className="kicker">Videos to make</p>
        {rows.length === 0 ? (
          <p className="text-base text-text-dim">No campaigns yet.</p>
        ) : (
          <Card className="grid gap-x-12 sm:grid-cols-2 xl:grid-cols-3">
            {rows.map((row) => {
              const value = valueOf(row.campaign.id, row.videos)
              const note =
                row.leftOut === 'cutter_batch'
                  ? "Made in the cutter's Batch tab"
                  : row.leftOut === 'last_batch'
                    ? 'Left out last time'
                    : value !== row.owes
                      ? `Owes ${row.owes} for these days`
                      : null
              return (
                <label key={row.campaign.id} className="flex min-h-tap items-center gap-3 border-b border-rule py-2.5">
                  <span className="flex min-w-0 flex-1 flex-col">
                    <span className={`truncate text-base font-semibold ${value === 0 ? 'text-text-dim' : 'text-text'}`}>{row.campaign.name}</span>
                    {note ? <span className="meta truncate text-state-later">{note}</span> : null}
                  </span>
                  <input
                    type="text"
                    inputMode="numeric"
                    pattern="[0-9]*"
                    aria-label={`${row.campaign.name} videos`}
                    value={typed[row.campaign.id] ?? String(row.videos)}
                    onChange={(e) => setTyped((t) => ({ ...t, [row.campaign.id]: e.target.value }))}
                    onFocus={(e) => e.target.select()}
                    className={`${INPUT_CLASS} numeric w-20 shrink-0 text-right text-lg`}
                  />
                </label>
              )
            })}
          </Card>
        )}
      </div>

      <button type="button" onClick={start} disabled={total === 0 || starting} className={`${buttonClass('now', 'big')} sm:max-w-md`}>
        Start · {total} {total === 1 ? 'video' : 'videos'}
      </button>
    </section>
  )
}

function chip(on: boolean): string {
  return `press inline-flex min-h-10 items-center justify-center gap-2 rounded-full border px-4 text-sm font-semibold transition-colors duration-200 ${
    on ? 'border-brand/60 bg-brand/15 text-text' : 'border-edge text-text-dim hover:border-edge-lit hover:text-text'
  }`
}

// --- The tracker -----------------------------------------------------------------

function Tracker({
  batch,
  marks,
  campaigns,
  accounts,
  reload,
}: {
  batch: BatchRowType
  marks: BatchMark[]
  campaigns: Campaign[]
  accounts: CampaignAccount[]
  reload: () => Promise<void>
}) {
  const data = useData()
  const rows = batchRows(marks, campaigns)
  const totals = batchTotals(rows)
  const undoable = lastPress(marks)
  const [problem, setProblem] = useState<string | null>(null)
  const [ending, setEnding] = useState(false)

  const lastTap = useRef(new Map<string, number>())
  const guarded = (key: string) => tooSoon(lastTap.current, key)

  const press = async (campaignId: string, stage: BatchStage, videos: number) => {
    if (videos === 0 || guarded(`${campaignId}:${stage}:${videos}`)) return
    setProblem(null)
    try {
      await data.markBatch({ batch_id: batch.id, campaign_id: campaignId, stage, videos })
    } catch (error) {
      setProblem(error instanceof Error ? error.message.replace(/^markBatch: /, '') : String(error))
    }
    await reload()
  }

  const undo = async () => {
    if (guarded('undo')) return
    setProblem(null)
    try {
      await data.undoBatchPress(batch.id)
    } catch (error) {
      setProblem(error instanceof Error ? error.message.replace(/^undoBatchPress: /, '') : String(error))
    }
    await reload()
  }

  const end = async () => {
    if (!ending) {
      setEnding(true)
      window.setTimeout(() => setEnding(false), 4000)
      return
    }
    await data.endBatch(batch.id)
    await reload()
  }

  const nameOf = (id: string) => campaigns.find((c) => c.id === id)?.name ?? 'a campaign'
  const share = (n: number) => (totals.planned > 0 ? `${Math.min(100, (n / totals.planned) * 100)}%` : '0%')
  const sums = tallies(marks)
  const outside = campaignsInOrder(campaigns, accounts).filter(
    (c) => c.archived_at === null && (sums.get(c.id)?.planned ?? 0) === 0,
  )

  return (
    <section className="flex w-full flex-col gap-6">
      <ScreenHeader
        kicker="Batch"
        title={
          totals.done ? (
            <span className="flex items-center gap-3">
              <CheckIcon className="draw-check h-8 w-8" />
              Batch done
            </span>
          ) : (
            <span className="numeric">
              {totals.edited} of {totals.planned} edited
            </span>
          )
        }
        meta={`${span(batch.first_day, batch.last_day)} · ${totals.filmed} filmed`}
      />

      <span aria-hidden className="relative -mt-2 h-1.5 overflow-hidden rounded-full bg-white/[0.07]">
        <span className="absolute inset-y-0 left-0 rounded-full bg-brand/35" style={{ width: share(totals.filmed) }} />
        <span className="absolute inset-y-0 left-0 rounded-full bg-brand" style={{ width: share(totals.edited) }} />
      </span>

      {problem ? (
        <p role="alert" className="meta -mt-2 text-state-blocked">
          {problem}
        </p>
      ) : null}

      {undoable ? (
        <button type="button" onClick={undo} className={`${buttonClass('quiet', 'small')} self-start`}>
          Undo · {undoable.videos === 1 ? '+1' : undoable.videos} {undoable.stage}, {nameOf(undoable.campaign_id)}
        </button>
      ) : null}

      <ul aria-label="Campaigns in this batch" className="flex flex-col">
        {rows.map((row) => (
          <CampaignRow key={row.campaign.id} row={row} onPress={press} />
        ))}
      </ul>

      {outside.length > 0 ? (
        <Disclosure summary="Add a campaign" trailing={`${outside.length} not in it`}>
          <ul className="flex flex-col divide-y divide-rule">
            {outside.map((campaign) => (
              <AddCampaign key={campaign.id} campaign={campaign} onAdd={(n) => press(campaign.id, 'planned', n)} />
            ))}
          </ul>
        </Disclosure>
      ) : null}

      <button type="button" onClick={end} className={`${buttonClass(ending ? 'blocked' : 'ghost', 'small')} self-center`}>
        {ending ? 'Tap again to end the batch' : 'End batch'}
      </button>
    </section>
  )
}

/** A fast double tap on a phone is two clicks: the second of two presses on
 *  the same button inside 350 ms is dropped. */
function tooSoon(lastTap: Map<string, number>, key: string): boolean {
  const at = performance.now()
  const before = lastTap.get(key) ?? -Infinity
  lastTap.set(key, at)
  return at - before < 350
}

function CampaignRow({
  row,
  onPress,
}: {
  row: BatchRow
  onPress: (campaignId: string, stage: BatchStage, videos: number) => Promise<void>
}) {
  const { campaign, tally } = row
  const [open, setOpen] = useState(false)
  const toFilm = Math.max(0, tally.planned - tally.filmed)
  const toEdit = Math.max(0, tally.filmed - tally.edited)
  const done = tally.edited >= tally.planned

  return (
    <li>
      {/* Wide, one line: the name, filmed, edited, More. */}
      <Card className="flex flex-col gap-3 py-4 wide:grid wide:grid-cols-[minmax(0,1fr)_14rem_14rem_4rem] wide:items-center wide:gap-x-4">
        <div className="flex items-center gap-3 wide:contents">
          <span className="flex min-w-0 flex-1 items-center gap-3">
            <span className={`min-w-0 flex-1 truncate text-base font-semibold wide:flex-initial ${done ? 'text-text-dim' : 'text-text'}`}>{campaign.name}</span>
            {done ? <CheckIcon aria-label="Done" className="draw-check h-5 w-5 shrink-0 text-text" /> : null}
          </span>
          <button
            type="button"
            aria-expanded={open}
            onClick={() => setOpen((o) => !o)}
            className="meta shrink-0 rounded-full px-2 py-1 font-semibold text-brand transition-colors duration-200 hover:text-text wide:order-1 wide:justify-self-end"
          >
            {open ? 'Close' : 'More'}
          </button>
        </div>

        <div className="grid grid-cols-2 gap-x-4 wide:contents">
          <Stage
            label="Filmed"
            count={tally.filmed}
            of={tally.planned}
            finished={toFilm === 0}
            plusLabel={`${campaign.name}: +1 filmed`}
            onPlus={() => onPress(campaign.id, 'filmed', 1)}
          />
          <Stage
            label="Edited"
            count={tally.edited}
            of={tally.planned}
            finished={done}
            waiting={toEdit === 0 && !done}
            plusLabel={`${campaign.name}: +1 edited`}
            onPlus={() => onPress(campaign.id, 'edited', 1)}
          />
        </div>

        {open ? (
          // Wide, under the counts they change (two of 14rem, More and the gaps).
          <div className="settle-in flex flex-col gap-2 border-t border-rule pt-3 wide:order-2 wide:col-span-full wide:pl-[calc(100%-34rem)]">
            <Amount
              key={`filmed-${toFilm}`}
              label="Filmed"
              hint={`${toFilm} left to film`}
              start={toFilm}
              max={toFilm}
              action="Add"
              onDone={(n) => onPress(campaign.id, 'filmed', n)}
            />
            <Amount
              key={`edited-${toEdit}`}
              label="Edited"
              hint={`${toEdit} filmed, not edited`}
              start={toEdit}
              max={toEdit}
              action="Add"
              onDone={(n) => onPress(campaign.id, 'edited', n)}
            />
            <Amount
              key={`planned-${tally.planned}-${tally.filmed}`}
              label="In batch"
              hint={tally.filmed > 0 ? `${tally.filmed} filmed, can't go lower` : 'Videos for these days'}
              start={tally.planned}
              min={tally.filmed}
              action="Save"
              onDone={(n) => onPress(campaign.id, 'planned', n - tally.planned)}
            />
          </div>
        ) : null}
      </Card>
    </li>
  )
}

/** One step of a campaign: "Filmed 16 / 28" and its +1. */
function Stage({
  label,
  count,
  of,
  finished,
  waiting = false,
  plusLabel,
  onPlus,
}: {
  label: string
  count: number
  of: number
  finished: boolean
  /** Nothing filmed to edit yet. */
  waiting?: boolean
  plusLabel: string
  onPlus: () => void
}) {
  return (
    // Wide, the +1 stays by the number it changes rather than at the far edge.
    <div className={`${TILE_CLASS} flex items-center justify-between gap-2 sm:justify-start sm:gap-4`}>
      <span className="flex min-w-0 flex-col sm:w-24">
        <span className="meta text-state-later">{label}</span>
        <span className="numeric text-lg font-semibold text-text">
          {count}
          <span className="text-base font-medium text-text-dim"> / {of}</span>
        </span>
      </span>
      {finished ? (
        <span className="flex h-11 w-11 shrink-0 items-center justify-center text-text-dim">
          <CheckIcon className="h-5 w-5" />
        </span>
      ) : (
        <button
          type="button"
          aria-label={plusLabel}
          disabled={waiting}
          onClick={onPlus}
          className="press flex h-11 min-w-11 shrink-0 items-center justify-center gap-0.5 rounded-full border border-edge bg-white/[0.04] px-3 text-base font-semibold text-text transition-colors duration-200 hover:border-edge-lit hover:bg-white/[0.08] disabled:cursor-not-allowed disabled:opacity-35"
        >
          <PlusIcon className="h-4 w-4" />1
        </button>
      )}
    </div>
  )
}

/** A whole amount at once: "finished filming 28", or 12 when he stopped. */
function Amount({
  label,
  hint,
  start,
  min = 0,
  max = 9999,
  action,
  onDone,
}: {
  label: string
  hint: string
  start: number
  min?: number
  max?: number
  action: string
  onDone: (n: number) => Promise<void>
}) {
  const [raw, setRaw] = useState(String(start))
  const value = parseCount(raw)
  const ok = value !== null && value >= min && value <= max && (action === 'Save' ? value !== start : value > 0)
  return (
    <form
      className="flex items-center gap-2"
      onSubmit={async (e) => {
        e.preventDefault()
        if (!ok || value === null) return
        await onDone(value)
        setRaw(action === 'Save' ? String(value) : '0')
      }}
    >
      <span className="flex min-w-0 flex-1 flex-col">
        <span className="text-sm font-semibold text-text">{label}</span>
        <span className="meta truncate text-state-later">{hint}</span>
      </span>
      <input
        type="text"
        inputMode="numeric"
        pattern="[0-9]*"
        aria-label={`${label} amount`}
        value={raw}
        onChange={(e) => setRaw(e.target.value)}
        onFocus={(e) => e.target.select()}
        className={`${INPUT_CLASS} numeric !min-h-10 w-16 shrink-0 !px-2 text-right`}
      />
      <button type="submit" disabled={!ok} className={`${buttonClass('quiet', 'small')} shrink-0`}>
        {action}
      </button>
    </form>
  )
}

function AddCampaign({ campaign, onAdd }: { campaign: Campaign; onAdd: (n: number) => Promise<void> }) {
  const [raw, setRaw] = useState('')
  const value = parseCount(raw)
  return (
    <li>
      <form
        className="flex min-h-tap items-center gap-2 py-2"
        onSubmit={async (e) => {
          e.preventDefault()
          if (value === null || value === 0) return
          await onAdd(value)
          setRaw('')
        }}
      >
        <span className="min-w-0 flex-1 truncate text-base font-semibold text-text-dim">{campaign.name}</span>
        <input
          type="text"
          inputMode="numeric"
          pattern="[0-9]*"
          placeholder="0"
          aria-label={`${campaign.name} videos`}
          value={raw}
          onChange={(e) => setRaw(e.target.value)}
          className={`${INPUT_CLASS} numeric !min-h-10 w-16 shrink-0 !px-2 text-right`}
        />
        <button type="submit" disabled={value === null || value === 0} className={`${buttonClass('quiet', 'small')} shrink-0`}>
          Add
        </button>
      </form>
    </li>
  )
}
