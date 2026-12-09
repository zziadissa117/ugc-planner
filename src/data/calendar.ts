// His own things on the calendar, and how the calendar looks.
//
// "Make it so people can add their own stuff inside of the planner's
// calendar, that they can also change colors and customize it more."
//
// Two tables (migration 0033). calendar_events is what he put there himself:
// every week on the days he picked, or once on a date. calendar_choices is
// how he set the calendar up, only ever added to: the latest row for a name
// is the choice, and null is the usual look.
//
// Nothing here touches the plan. His own thing is not a session, blocks
// nothing, and nothing is counted from it. The week still runs Sunday to
// Saturday everywhere else (weekPosition) - "week starts on" only moves the
// calendar's columns.

import type { CalendarChoice, CalendarEvent, PlanBlockKind } from './schema'
import { WEEK_ORDER, planWeekday, type SegmentKind } from './weeklyPlan'

// --- Colours ----------------------------------------------------------------

/** The colours offered, before "any color". Lowercase, as the SQL takes them. */
export const CALENDAR_COLORS: readonly { name: string; hex: string }[] = [
  { name: 'Purple', hex: '#8e5cf0' },
  { name: 'Pink', hex: '#e2559b' },
  { name: 'Red', hex: '#dd4b50' },
  { name: 'Orange', hex: '#ec7a33' },
  { name: 'Yellow', hex: '#efc142' },
  { name: 'Lime', hex: '#9bcb3c' },
  { name: 'Green', hex: '#2c9c5c' },
  { name: 'Teal', hex: '#159e96' },
  { name: 'Sky', hex: '#36a5e8' },
  { name: 'Blue', hex: '#4466ee' },
  { name: 'Grey', hex: '#6c7482' },
]

/** What a new thing starts as: a colour no session and no state uses. */
export const NEW_EVENT_COLOR = CALENDAR_COLORS[0].hex

const HEX = /^#[0-9a-f]{6}$/

function channels(hex: string): [number, number, number] {
  return [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16)) as [number, number, number]
}

/** `hex` mixed towards white (amount > 0) or black (amount < 0). */
export function shade(hex: string, amount: number): string {
  const target = amount > 0 ? 255 : 0
  const by = Math.abs(amount)
  return `#${channels(hex)
    .map((c) => Math.round(c + (target - c) * by).toString(16).padStart(2, '0'))
    .join('')}`
}

/** The text colour that reads on `hex`: white, or near-black on a light one. */
export function inkOn(hex: string): string {
  const [r, g, b] = channels(hex).map((c) => {
    const v = c / 255
    return v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4
  })
  return 0.2126 * r + 0.7152 * g + 0.0722 * b > 0.36 ? '#14161b' : '#ffffff'
}

// --- The look -----------------------------------------------------------------

/** What can be given a colour: the parts of a recording session, and the two
 *  other kinds of session. */
export type CalendarPart = SegmentKind | Exclude<PlanBlockKind, 'record'>

export const CALENDAR_PARTS: readonly { part: CalendarPart; label: string; usual: string }[] = [
  { part: 'trybe', label: 'Trybe', usual: '#7b98fb' },
  { part: 'base', label: 'Base UGC', usual: '#3551d1' },
  { part: 'media_maxing', label: 'Media maxing', usual: '#2d47bb' },
  { part: 'ideate', label: 'Ideate', usual: '#86a8ff' },
  { part: 'backup', label: 'Backup', usual: '#4a4f5a' },
]

export interface CalendarLook {
  /** Only the parts he changed; the rest keep the usual blue. */
  colors: Partial<Record<CalendarPart, string>>
  /** The hours shown, in minutes: whole hours, 0 to 1440. */
  from: number
  to: number
  weekStart: 'sunday' | 'monday'
}

export const USUAL_LOOK: CalendarLook = { colors: {}, from: 6 * 60, to: 24 * 60, weekStart: 'sunday' }

/** The look his choices come to. A value this build cannot read is the usual
 *  look, never an error. */
export function lookFrom(choices: readonly CalendarChoice[]): CalendarLook {
  const latest = new Map<string, CalendarChoice>()
  for (const row of choices) {
    const held = latest.get(row.name)
    if (!held || Date.parse(row.made_at) >= Date.parse(held.made_at)) latest.set(row.name, row)
  }
  const value = (name: string) => latest.get(name)?.value ?? null
  const hour = (name: string, usual: number) => {
    const text = value(name)
    const minute = text === null ? NaN : Number(text)
    return Number.isInteger(minute) && minute % 60 === 0 && minute >= 0 && minute <= 1440 ? minute : usual
  }

  const colors: CalendarLook['colors'] = {}
  for (const { part } of CALENDAR_PARTS) {
    const color = value(`color_${part}`)
    if (color !== null && HEX.test(color)) colors[part] = color
  }
  const from = hour('day_from', USUAL_LOOK.from)
  const to = hour('day_to', USUAL_LOOK.to)
  return {
    colors,
    ...(from < to ? { from, to } : { from: USUAL_LOOK.from, to: USUAL_LOOK.to }),
    weekStart: value('week_start') === 'monday' ? 'monday' : 'sunday',
  }
}

/** The choices that turn `before` into `after`, by name: only what changed,
 *  with null for anything back to usual. */
export function choicesBetween(before: CalendarLook, after: CalendarLook): Record<string, string | null> {
  const written = (look: CalendarLook): Record<string, string | null> => ({
    ...Object.fromEntries(CALENDAR_PARTS.map(({ part }) => [`color_${part}`, look.colors[part] ?? null])),
    day_from: look.from === USUAL_LOOK.from ? null : String(look.from),
    day_to: look.to === USUAL_LOOK.to ? null : String(look.to),
    week_start: look.weekStart === USUAL_LOOK.weekStart ? null : look.weekStart,
  })
  const old = written(before)
  return Object.fromEntries(Object.entries(written(after)).filter(([name, value]) => old[name] !== value))
}

/** The stored weekdays (0 = Monday) in the order his calendar shows them. */
export function weekOrder(weekStart: CalendarLook['weekStart']): readonly number[] {
  return weekStart === 'monday' ? [0, 1, 2, 3, 4, 5, 6] : WEEK_ORDER
}

/** The hours to draw: the ones he picked, stretched to whole hours around
 *  anything outside them - a calendar never hides something that is on it. */
export function hoursShown(
  look: Pick<CalendarLook, 'from' | 'to'>,
  items: readonly { start_minute: number; duration_minutes: number }[],
): { first: number; last: number } {
  let first = look.from
  let last = look.to
  for (const item of items) {
    first = Math.min(first, Math.floor(item.start_minute / 60) * 60)
    last = Math.max(last, Math.ceil((item.start_minute + item.duration_minutes) / 60) * 60)
  }
  return { first, last: Math.min(last, 1440) }
}

// --- Weeks and days -------------------------------------------------------------

export interface CalendarDay {
  /** 0 = Monday, as stored. */
  weekday: number
  /** YYYY-MM-DD, his day. */
  date: string
}

export function isoDay(date: Date): string {
  const p = (n: number) => String(n).padStart(2, '0')
  return `${date.getFullYear()}-${p(date.getMonth() + 1)}-${p(date.getDate())}`
}

/** A YYYY-MM-DD as that day at noon, his time. */
export function dayAt(date: string): Date {
  const [y, m, d] = date.split('-').map(Number)
  return new Date(y, m - 1, d, 12)
}

/** The seven days of the week `offset` weeks from the one `now` is in. */
export function weekDays(now: Date, offset: number, weekStart: CalendarLook['weekStart']): CalendarDay[] {
  const order = weekOrder(weekStart)
  const into = order.indexOf(planWeekday(now))
  return order.map((weekday, i) => ({
    weekday,
    date: isoDay(new Date(now.getFullYear(), now.getMonth(), now.getDate() - into + i + offset * 7, 12)),
  }))
}

/** "This week", "Next week", "Dec 27 – Jan 2". */
export function weekName(days: readonly CalendarDay[], offset: number): string {
  if (offset === 0) return 'This week'
  if (offset === 1) return 'Next week'
  if (offset === -1) return 'Last week'
  const a = dayAt(days[0].date)
  const b = dayAt(days[6].date)
  const day = (d: Date) => d.toLocaleDateString('en-US', { month: 'short', day: 'numeric' })
  return `${day(a)} – ${a.getMonth() === b.getMonth() ? b.getDate() : day(b)}`
}

// --- His own things ---------------------------------------------------------------

/** A set of stored weekdays as calendar_events.weekdays keeps it. */
export function daysMask(weekdays: Iterable<number>): number {
  let mask = 0
  for (const weekday of weekdays) mask |= 1 << weekday
  return mask
}

export function hasDay(mask: number, weekday: number): boolean {
  return (mask & (1 << weekday)) !== 0
}

export function isOn(event: Pick<CalendarEvent, 'weekdays' | 'on_date'>, day: CalendarDay): boolean {
  return event.weekdays !== null ? hasDay(event.weekdays, day.weekday) : event.on_date === day.date
}

// --- Side by side -------------------------------------------------------------------

/** Where each item of a day goes when some are on at the same time: its lane,
 *  out of how many. On its own, an item has the whole column. */
export function lanes<T extends { start_minute: number; duration_minutes: number }>(items: readonly T[]): Map<T, { lane: number; of: number }> {
  const placed = new Map<T, { lane: number; of: number }>()
  const sorted = [...items].sort((a, b) => a.start_minute - b.start_minute || b.duration_minutes - a.duration_minutes)
  let group: T[] = []
  let laneEnds: number[] = []
  const close = () => {
    for (const item of group) placed.get(item)!.of = laneEnds.length
    group = []
    laneEnds = []
  }
  for (const item of sorted) {
    if (group.length > 0 && item.start_minute >= Math.max(...laneEnds)) close()
    const free = laneEnds.findIndex((end) => end <= item.start_minute)
    const lane = free === -1 ? laneEnds.length : free
    laneEnds[lane] = item.start_minute + item.duration_minutes
    placed.set(item, { lane, of: 1 })
    group.push(item)
  }
  close()
  return placed
}
