// His own things on the calendar, and how it looks (migration 0033).

import 'fake-indexeddb/auto'
import { IDBFactory } from 'fake-indexeddb'
import { beforeEach, describe, expect, it } from 'vitest'

import {
  CALENDAR_COLORS,
  USUAL_LOOK,
  choicesBetween,
  daysMask,
  hoursShown,
  inkOn,
  isOn,
  lanes,
  lookFrom,
  shade,
  weekDays,
  weekName,
  type CalendarLook,
} from './calendar'
import { LocalDatabase } from './local/db'
import { LocalAdapter } from './local/LocalAdapter'

const USER = '11111111-1111-4111-8111-111111111111'
let adapter: LocalAdapter

beforeEach(async () => {
  indexedDB = new IDBFactory()
  const db = new LocalDatabase(`calendar-${crypto.randomUUID()}`)
  adapter = new LocalAdapter(db, USER)
  await db.open()
})

const gym = { title: ' Gym ', color: '#2C9C5C', weekdays: daysMask([0, 5]), on_date: null, start_minute: 1140, duration_minutes: 90 }

describe('his own things', () => {
  it('saves one, changes it in place, and queues every write', async () => {
    const saved = await adapter.saveCalendarEvent(gym)
    expect(saved).toMatchObject({ title: 'Gym', color: '#2c9c5c', weekdays: 33, on_date: null, removed_at: null })
    const changed = await adapter.saveCalendarEvent({ ...gym, id: saved.id, title: 'Run', weekdays: null, on_date: '2026-12-17' })
    expect(changed).toMatchObject({ id: saved.id, title: 'Run', weekdays: null, on_date: '2026-12-17', created_at: saved.created_at })
    expect(await adapter.listCalendarEvents()).toHaveLength(1)
    const queued = (await adapter.listPendingWrites()).filter((w) => w.table_name === 'calendar_events')
    expect(queued.map((w) => w.op)).toEqual(['insert', 'update'])
  })

  it('takes one off the calendar but keeps the row, so the other device hears of it', async () => {
    const saved = await adapter.saveCalendarEvent(gym)
    await adapter.removeCalendarEvent(saved.id)
    expect(await adapter.listCalendarEvents()).toEqual([])
    const last = (await adapter.listPendingWrites()).at(-1)!
    expect(last).toMatchObject({ table_name: 'calendar_events', op: 'update' })
    expect((last.payload as { removed_at: string | null }).removed_at).not.toBeNull()
  })

  it('refuses what the database would', async () => {
    await expect(adapter.saveCalendarEvent({ ...gym, title: '  ' })).rejects.toThrow(/title/)
    await expect(adapter.saveCalendarEvent({ ...gym, color: 'green' })).rejects.toThrow(/color/)
    await expect(adapter.saveCalendarEvent({ ...gym, weekdays: null })).rejects.toThrow(/every week/)
    await expect(adapter.saveCalendarEvent({ ...gym, on_date: '2026-12-17' })).rejects.toThrow(/every week/)
    await expect(adapter.saveCalendarEvent({ ...gym, duration_minutes: 301 })).rejects.toThrow(/midnight/)
  })

  it('are on every week, or on one date', () => {
    const monday = { weekday: 0, date: '2026-12-07' }
    expect(isOn({ weekdays: daysMask([0, 5]), on_date: null }, monday)).toBe(true)
    expect(isOn({ weekdays: daysMask([1]), on_date: null }, monday)).toBe(false)
    expect(isOn({ weekdays: null, on_date: '2026-12-07' }, monday)).toBe(true)
    expect(isOn({ weekdays: null, on_date: '2026-12-14' }, monday)).toBe(false)
  })
})

describe('the look', () => {
  it('is the usual one until he changes it, then the latest of each choice', async () => {
    expect(lookFrom(await adapter.listCalendarChoices())).toEqual(USUAL_LOOK)
    await adapter.chooseCalendar({ color_trybe: '#e2559b', day_from: '480' })
    await adapter.chooseCalendar({ color_trybe: '#159e96', week_start: 'monday' })
    expect(lookFrom(await adapter.listCalendarChoices())).toEqual({ colors: { trybe: '#159e96' }, from: 480, to: 1440, weekStart: 'monday' })
    await adapter.chooseCalendar({ color_trybe: null, day_from: null, week_start: null })
    expect(lookFrom(await adapter.listCalendarChoices())).toEqual(USUAL_LOOK)
  })

  it('reads anything it does not understand as the usual look', async () => {
    await adapter.chooseCalendar({ color_base: 'blueish', day_from: '1200', day_to: '600', week_start: 'friday', something_new: 'x' })
    expect(lookFrom(await adapter.listCalendarChoices())).toEqual(USUAL_LOOK)
  })

  it('writes only what changed, and null for back to usual', () => {
    const mine: CalendarLook = { colors: { ideate: '#159e96' }, from: 480, to: 1440, weekStart: 'sunday' }
    expect(choicesBetween(USUAL_LOOK, mine)).toEqual({ color_ideate: '#159e96', day_from: '480' })
    expect(choicesBetween(mine, USUAL_LOOK)).toEqual({ color_ideate: null, day_from: null })
    expect(choicesBetween(mine, mine)).toEqual({})
  })

  it('never hides something outside the hours picked', () => {
    const look = { from: 9 * 60, to: 17 * 60 }
    expect(hoursShown(look, [])).toEqual({ first: 540, last: 1020 })
    expect(hoursShown(look, [{ start_minute: 5 * 60 + 30, duration_minutes: 30 }, { start_minute: 23 * 60, duration_minutes: 60 }])).toEqual({ first: 300, last: 1440 })
  })

  it('puts dark text on a light colour and white on the rest', () => {
    const ink = Object.fromEntries(CALENDAR_COLORS.map((c) => [c.name, inkOn(c.hex)]))
    expect(ink).toMatchObject({ Yellow: '#14161b', Lime: '#14161b', Purple: '#ffffff', Blue: '#ffffff', Grey: '#ffffff', Green: '#ffffff' })
    expect(shade('#808080', 1)).toBe('#ffffff')
    expect(shade('#808080', -1)).toBe('#000000')
  })
})

describe('the week shown', () => {
  // Tuesday 8 December 2026.
  const now = new Date(2026, 11, 8, 23)

  it('has the dates of the week, from the day he starts it on', () => {
    expect(weekDays(now, 0, 'sunday').map((d) => d.date)).toEqual(['06', '07', '08', '09', '10', '11', '12'].map((d) => `2026-12-${d}`))
    expect(weekDays(now, 0, 'monday')[0]).toEqual({ weekday: 0, date: '2026-12-07' })
    expect(weekDays(now, 0, 'monday')[6]).toEqual({ weekday: 6, date: '2026-12-13' })
    expect(weekDays(now, 1, 'sunday')[0]).toEqual({ weekday: 6, date: '2026-12-13' })
  })

  it('is named', () => {
    const name = (offset: number) => weekName(weekDays(now, offset, 'sunday'), offset)
    expect([-1, 0, 1, 2, 3].map(name)).toEqual(['Last week', 'This week', 'Next week', 'Dec 20 – 26', 'Dec 27 – Jan 2'])
  })
})

describe('things on at the same time', () => {
  const at = (start: number, length: number) => ({ start_minute: start, duration_minutes: length })

  it('sit side by side, and one on its own keeps the whole column', () => {
    const work = at(540, 480)
    const lunch = at(720, 60)
    const call = at(780, 30)
    const gym = at(1020, 60)
    const placed = lanes([gym, lunch, work, call])
    expect(placed.get(work)).toEqual({ lane: 0, of: 2 })
    expect(placed.get(lunch)).toEqual({ lane: 1, of: 2 })
    // Starts as lunch ends: the same lane.
    expect(placed.get(call)).toEqual({ lane: 1, of: 2 })
    // Starts as work ends: nothing beside it.
    expect(placed.get(gym)).toEqual({ lane: 0, of: 1 })
  })
})
