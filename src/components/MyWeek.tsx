// MY WEEK - TODAY's calendar, and his own things on it.
//
// "Make it so people can add their own stuff inside of the planner's
// calendar, that they can also change colors and customize it more."
//
// A tap on an empty time (or Add) puts something of his there: a name, every
// week on the days he picks or just once, from when to when, and a colour. A
// tap on it changes or removes it. Customize - or a tap on a session - sets
// the sessions' colours, the hours shown and the first day of the week.
// "Edit my week" is still where the sessions themselves are placed.

import { useState, type FormEvent } from 'react'
import { Link } from 'react-router-dom'

import type { CalendarEvent, CalendarEventInput, PlanBlock } from '../data'
import {
  CALENDAR_PARTS,
  NEW_EVENT_COLOR,
  USUAL_LOOK,
  choicesBetween,
  dayAt,
  daysMask,
  hasDay,
  isoDay,
  weekDays,
  weekName,
  weekOrder,
  type CalendarDay,
  type CalendarLook,
  type CalendarPart,
} from '../data/calendar'
import { CALENDAR_TITLE_MAX_LENGTH } from '../data/constraints'
import { useData } from '../data/useData'
import { WEEKDAYS, WEEKDAYS_SHORT, clock, planWeekday, type DraftBlock } from '../data/weeklyPlan'
import { ColorPicker } from './ColorPicker'
import { BackIcon, ChevronRightIcon, PlusIcon, TrashIcon } from './icons'
import { Sheet } from './Sheet'
import { INPUT_CLASS } from './styles'
import { Button, SectionLabel } from './ui'
import { WeekCalendar } from './WeekCalendar'

const DAY = 24 * 60
const ARROW =
  'press flex size-10 shrink-0 items-center justify-center rounded-full text-text-dim transition-colors duration-200 hover:bg-white/[0.05] hover:text-text'
const LINK = 'uppercase transition-colors duration-200 hover:text-text text-brand'

/** One of his things while it is in the form. */
interface EventDraft {
  id?: string
  title: string
  color: string
  weekly: boolean
  weekdays: number
  date: string
  start: number
  end: number
}

type Open = { form: 'event'; draft: EventDraft } | { form: 'look'; part: CalendarPart } | null

export function MyWeek({
  blocks,
  minutesPerDay,
  events,
  look,
  now,
  onSaved,
}: {
  blocks: PlanBlock[]
  minutesPerDay: number
  events: CalendarEvent[]
  look: CalendarLook
  now: Date
  /** Reads the screen again after a save. */
  onSaved: () => Promise<void>
}) {
  const data = useData()
  const [offset, setOffset] = useState(0)
  const [open, setOpen] = useState<Open>(null)
  const [reveal, setReveal] = useState<{ minute: number } | null>(null)
  const days = weekDays(now, offset, look.weekStart)
  const close = () => setOpen(null)

  function add(day: CalendarDay, start: number) {
    setOpen({
      form: 'event',
      draft: {
        title: '',
        color: NEW_EVENT_COLOR,
        weekly: true,
        weekdays: daysMask([day.weekday]),
        date: day.date,
        start,
        end: Math.min(start + 60, DAY),
      },
    })
  }

  /** From the button, which says no time: the next whole hour today, or 9 am
   *  on the first day of a week he is looking ahead at. */
  function addFromButton() {
    if (offset !== 0) return add(days[0], 9 * 60)
    add({ weekday: planWeekday(now), date: isoDay(now) }, Math.min(now.getHours() + 1, 23) * 60)
  }

  function change(event: CalendarEvent) {
    const date = event.on_date ?? days.find((d) => event.weekdays !== null && hasDay(event.weekdays, d.weekday))!.date
    setOpen({
      form: 'event',
      draft: {
        id: event.id,
        title: event.title,
        color: event.color,
        weekly: event.weekdays !== null,
        weekdays: event.weekdays ?? daysMask([planWeekday(dayAt(date))]),
        date,
        start: event.start_minute,
        end: event.start_minute + event.duration_minutes,
      },
    })
  }

  async function saveEvent(input: CalendarEventInput) {
    await data.saveCalendarEvent(input)
    await onSaved()
    // Show him the week it is in, scrolled to it.
    if (input.on_date !== null) {
      const [first] = weekDays(now, 0, look.weekStart)
      setOffset(Math.floor(Math.round((dayAt(input.on_date).getTime() - dayAt(first.date).getTime()) / 86_400_000) / 7))
    }
    setReveal({ minute: input.start_minute })
    close()
  }

  async function removeEvent(id: string) {
    await data.removeCalendarEvent(id)
    await onSaved()
    close()
  }

  async function saveLook(next: CalendarLook) {
    const changed = choicesBetween(look, next)
    if (Object.keys(changed).length > 0) {
      await data.chooseCalendar(changed)
      await onSaved()
    }
    close()
  }

  return (
    <section className="flex flex-col gap-3" aria-label="My week">
      <SectionLabel
        trailing={
          <span className="flex items-center gap-4">
            <button type="button" onClick={() => setOpen({ form: 'look', part: 'trybe' })} className={LINK}>
              Customize
            </button>
            <Link to="/start" className={LINK}>
              Edit my week
            </Link>
          </span>
        }
      >
        My week
      </SectionLabel>

      <div className="flex items-center gap-2">
        <div className="-ml-2.5 flex items-center">
          <button type="button" aria-label="The week before" onClick={() => setOffset((o) => o - 1)} className={ARROW}>
            <BackIcon className="h-5 w-5" />
          </button>
          <span role="status" className="min-w-[5.5rem] text-center text-base font-semibold tabular-nums text-text">
            {weekName(days, offset)}
          </span>
          <button type="button" aria-label="The week after" onClick={() => setOffset((o) => o + 1)} className={ARROW}>
            <ChevronRightIcon className="h-5 w-5" />
          </button>
        </div>
        <span className="flex-1" />
        {offset !== 0 ? (
          <button type="button" onClick={() => setOffset(0)} className="press px-2 text-sm font-semibold text-brand transition-colors duration-200 hover:text-text">
            Today
          </button>
        ) : null}
        <Button size="small" onClick={addFromButton} aria-label="Add to my calendar">
          <PlusIcon className="h-4 w-4" />
          Add
        </Button>
      </div>

      <WeekCalendar
        blocks={blocks}
        minutesPerDay={minutesPerDay}
        readOnly
        look={look}
        events={events}
        days={days}
        reveal={reveal}
        onTap={{
          time: (weekday, minute) => add(days.find((d) => d.weekday === weekday)!, minute),
          event: change,
          block: (block: DraftBlock) => setOpen({ form: 'look', part: block.kind === 'record' ? 'trybe' : block.kind }),
        }}
      />

      {open?.form === 'event' ? (
        <EventSheet draft={open.draft} weekStart={look.weekStart} onSave={saveEvent} onRemove={removeEvent} onClose={close} />
      ) : null}
      {open?.form === 'look' ? <LookSheet look={look} part={open.part} onSave={saveLook} onClose={close} /> : null}
    </section>
  )
}

const LABEL = 'text-sm font-semibold text-text-dim'

/** A few choices side by side, one of them on. */
function Choice<T extends string>({
  label,
  options,
  value,
  onPick,
}: {
  label: string
  options: readonly { value: T; label: string }[]
  value: T
  onPick: (value: T) => void
}) {
  return (
    <div role="group" aria-label={label} className="grid auto-cols-fr grid-flow-col gap-1 rounded-full border border-edge bg-[#0f1116] p-1">
      {options.map((option) => (
        <button
          key={option.value}
          type="button"
          aria-pressed={option.value === value}
          onClick={() => onPick(option.value)}
          className={`press min-h-10 rounded-full px-3 text-sm font-semibold transition-colors duration-200 ${
            option.value === value ? 'bg-brand/15 text-text shadow-[inset_0_0_0_1px_rgba(134,168,255,0.45)]' : 'text-text-dim hover:text-text'
          }`}
        >
          {option.label}
        </button>
      ))}
    </div>
  )
}

/** "18:30" for a time box. Midnight at the end of the day reads 00:00. */
const boxTime = (minute: number) => `${String(Math.floor(minute / 60) % 24).padStart(2, '0')}:${String(minute % 60).padStart(2, '0')}`
const readTime = (text: string): number | null => {
  const match = /^(\d{2}):(\d{2})/.exec(text)
  return match ? Number(match[1]) * 60 + Number(match[2]) : null
}

function EventSheet({
  draft: initial,
  weekStart,
  onSave,
  onRemove,
  onClose,
}: {
  draft: EventDraft
  weekStart: CalendarLook['weekStart']
  onSave: (input: CalendarEventInput) => Promise<void>
  onRemove: (id: string) => Promise<void>
  onClose: () => void
}) {
  const [draft, setDraft] = useState(initial)
  const [problem, setProblem] = useState<string | null>(null)
  const [removing, setRemoving] = useState(false)
  const set = (patch: Partial<EventDraft>) => {
    setDraft((current) => ({ ...current, ...patch }))
    setProblem(null)
  }

  async function submit(event: FormEvent) {
    event.preventDefault()
    const title = draft.title.trim()
    if (!title) return setProblem('Give it a name.')
    if (draft.weekly && draft.weekdays === 0) return setProblem('Pick at least one day.')
    if (!draft.weekly && !draft.date) return setProblem('Pick the date.')
    if (draft.end <= draft.start) return setProblem('It has to end after it starts, by midnight at the latest.')
    await onSave({
      id: draft.id,
      title,
      color: draft.color,
      weekdays: draft.weekly ? draft.weekdays : null,
      on_date: draft.weekly ? null : draft.date,
      start_minute: draft.start,
      duration_minutes: draft.end - draft.start,
    })
  }

  return (
    <Sheet title={draft.id ? 'Change it' : 'Add to my calendar'} onClose={onClose}>
      <form noValidate onSubmit={(event) => void submit(event)} className="flex flex-col gap-5">
        <input
          data-first
          type="text"
          aria-label="Name"
          placeholder="Gym, class, work..."
          autoComplete="off"
          maxLength={CALENDAR_TITLE_MAX_LENGTH}
          value={draft.title}
          onChange={(event) => set({ title: event.target.value })}
          className={`${INPUT_CLASS} w-full text-base`}
        />

        <div className="flex flex-col gap-3">
          <Choice
            label="How often"
            options={[
              { value: 'weekly', label: 'Every week' },
              { value: 'once', label: 'Just once' },
            ]}
            value={draft.weekly ? 'weekly' : 'once'}
            onPick={(value) => set({ weekly: value === 'weekly' })}
          />
          {draft.weekly ? (
            <div role="group" aria-label="Days" className="grid grid-cols-7 gap-1.5">
              {weekOrder(weekStart).map((weekday) => {
                const on = hasDay(draft.weekdays, weekday)
                return (
                  <button
                    key={weekday}
                    type="button"
                    aria-label={WEEKDAYS[weekday]}
                    aria-pressed={on}
                    onClick={() => set({ weekdays: draft.weekdays ^ (1 << weekday) })}
                    className={`press min-h-11 rounded-xl border text-[13px] font-semibold transition-colors duration-200 ${
                      on ? 'border-brand/60 bg-brand/15 text-text' : 'border-edge text-state-later hover:text-text'
                    }`}
                  >
                    {WEEKDAYS_SHORT[weekday]}
                  </button>
                )
              })}
            </div>
          ) : (
            <input
              type="date"
              aria-label="Date"
              value={draft.date}
              onChange={(event) => set({ date: event.target.value })}
              className={`${INPUT_CLASS} w-full min-w-0 appearance-none text-base`}
            />
          )}
        </div>

        <div className="grid grid-cols-2 gap-3">
          <label className="flex min-w-0 flex-col gap-1.5">
            <span className={LABEL}>From</span>
            <input
              type="time"
              value={boxTime(draft.start)}
              onChange={(event) => {
                const start = readTime(event.target.value)
                // It keeps its length when it starts at another time.
                if (start !== null) set({ start, end: Math.min(DAY, start + Math.max(15, draft.end - draft.start)) })
              }}
              className={`${INPUT_CLASS} w-full min-w-0 appearance-none text-base`}
            />
          </label>
          <label className="flex min-w-0 flex-col gap-1.5">
            <span className={LABEL}>To</span>
            <input
              type="time"
              value={boxTime(draft.end)}
              onChange={(event) => {
                const end = readTime(event.target.value)
                if (end !== null) set({ end: end === 0 ? DAY : end })
              }}
              className={`${INPUT_CLASS} w-full min-w-0 appearance-none text-base`}
            />
          </label>
        </div>

        <ColorPicker label="Color" value={draft.color} onPick={(color) => set({ color: color ?? NEW_EVENT_COLOR })} />

        {problem ? (
          <p role="alert" className="text-base text-state-waiting">
            {problem}
          </p>
        ) : null}

        <div className="flex gap-3">
          {draft.id ? (
            <Button
              variant={removing ? 'blocked' : 'quiet'}
              // Two taps, the second on the same button saying what it does.
              onClick={() => (removing ? void onRemove(draft.id!) : setRemoving(true))}
            >
              <TrashIcon className="h-4 w-4" />
              {removing ? 'Yes, remove' : 'Remove'}
            </Button>
          ) : null}
          <Button type="submit" variant="now" className="flex-1">
            {draft.id ? 'Save' : 'Add'}
          </Button>
        </div>
      </form>
    </Sheet>
  )
}

const HOURS = Array.from({ length: 25 }, (_, h) => h * 60)
const hourName = (minute: number) => (minute === 0 || minute === DAY ? 'Midnight' : minute === DAY / 2 ? 'Noon' : clock(minute).replace(':00', ''))

function LookSheet({
  look,
  part: opened,
  onSave,
  onClose,
}: {
  look: CalendarLook
  part: CalendarPart
  onSave: (look: CalendarLook) => Promise<void>
  onClose: () => void
}) {
  const [draft, setDraft] = useState(look)
  const [part, setPart] = useState(opened)
  const current = CALENDAR_PARTS.find((p) => p.part === part)!
  const usual = Object.keys(choicesBetween(USUAL_LOOK, draft)).length === 0

  function paint(color: string | null) {
    setDraft((before) => {
      const colors = { ...before.colors }
      if (color === null) delete colors[part]
      else colors[part] = color
      return { ...before, colors }
    })
  }

  return (
    <Sheet title="Customize my calendar" onClose={onClose}>
      <div className="flex flex-col gap-6">
        <section className="flex flex-col gap-3">
          <h3 className={LABEL}>Session colors</h3>
          <div role="group" aria-label="Session" className="flex flex-wrap gap-2">
            {CALENDAR_PARTS.map((p) => (
              <button
                key={p.part}
                type="button"
                aria-pressed={p.part === part}
                onClick={() => setPart(p.part)}
                className={`press flex min-h-10 items-center gap-2 rounded-full border px-3.5 text-sm font-semibold transition-colors duration-200 ${
                  p.part === part ? 'border-brand/60 bg-brand/15 text-text' : 'border-edge text-text-dim hover:text-text'
                }`}
              >
                <span aria-hidden className="size-3 rounded-full" style={{ background: draft.colors[p.part] ?? p.usual }} />
                {p.label}
              </button>
            ))}
          </div>
          <ColorPicker label={`${current.label} color`} value={draft.colors[part] ?? null} usual={current.usual} onPick={paint} />
          <p className="meta text-state-later">For something you added, tap it on the calendar.</p>
        </section>

        <section className="flex flex-col gap-3">
          <h3 className={LABEL}>Hours shown</h3>
          <div className="grid grid-cols-[1fr_auto_1fr] items-center gap-3">
            <select
              aria-label="First hour"
              value={draft.from}
              onChange={(event) => setDraft({ ...draft, from: Number(event.target.value) })}
              className={`${INPUT_CLASS} w-full min-w-0 text-base`}
            >
              {HOURS.filter((h) => h < draft.to).map((h) => (
                <option key={h} value={h}>
                  {hourName(h)}
                </option>
              ))}
            </select>
            <span className="text-base text-text-dim">to</span>
            <select
              aria-label="Last hour"
              value={draft.to}
              onChange={(event) => setDraft({ ...draft, to: Number(event.target.value) })}
              className={`${INPUT_CLASS} w-full min-w-0 text-base`}
            >
              {HOURS.filter((h) => h > draft.from).map((h) => (
                <option key={h} value={h}>
                  {hourName(h)}
                </option>
              ))}
            </select>
          </div>
        </section>

        <section className="flex flex-col gap-3">
          <h3 className={LABEL}>Week starts on</h3>
          <Choice
            label="Week starts on"
            options={[
              { value: 'sunday', label: 'Sunday' },
              { value: 'monday', label: 'Monday' },
            ]}
            value={draft.weekStart}
            onPick={(weekStart) => setDraft({ ...draft, weekStart })}
          />
        </section>

        <div className="flex flex-col gap-2">
          <Button variant="now" onClick={() => void onSave(draft)}>
            Save
          </Button>
          {usual ? null : (
            <Button variant="ghost" size="small" onClick={() => setDraft(USUAL_LOOK)}>
              Back to the usual look
            </Button>
          )}
        </div>
      </div>
    </Sheet>
  )
}
