// The batch (src/data/batch.ts and the adapter's batch intents): how many
// videos each campaign needs for the days he records for, and the planned /
// filmed / edited counts, which are only ever sums of marks.

import 'fake-indexeddb/auto'
import { IDBFactory } from 'fake-indexeddb'
import { beforeEach, describe, expect, it, onTestFinished, vi } from 'vitest'

import { batchRows, batchTotals, daysIn, lastPress, openBatch, planRows, shareOfWeek, tallies } from './batch'
import { DataError, LocalAdapter } from './local/LocalAdapter'
import { LocalDatabase } from './local/db'
import type { Batch, BatchMark, Campaign } from './schema'

const USER = '11111111-1111-4111-8111-111111111111'
// 2026-11-30 is a Monday.
const MONDAY = '2026-11-30'
const SUNDAY = '2026-12-06'

let adapter: LocalAdapter

beforeEach(async () => {
  indexedDB = new IDBFactory()
  const db = new LocalDatabase(`batch-${crypto.randomUUID()}`)
  adapter = new LocalAdapter(db, USER)
  await db.open()
})

const campaign = (name: string, postsPerWeek: number, extra: Partial<Parameters<LocalAdapter['createCampaign']>[0]> = {}) =>
  adapter.createCampaign({
    name,
    company: null,
    default_setup: 'face',
    posts_per_week: postsPerWeek,
    pay_per_video_cents: 1000,
    cycle_size: null,
    ...extra,
  })

const queued = async (table: string) => (await adapter.listPendingWrites()).filter((w) => w.table_name === table)

describe('how many a campaign needs', () => {
  it('is exactly what it owes a week, for any seven days in a row', () => {
    for (const weekly of [7, 11, 14, 20, 21, 28, 175]) {
      expect(shareOfWeek(weekly, MONDAY, SUNDAY)).toBe(weekly)
      expect(shareOfWeek(weekly, '2026-12-03', '2026-12-09')).toBe(weekly)
    }
    expect(daysIn(MONDAY, SUNDAY)).toBe(7)
  })

  it('splits a week into batches that add up to it, never rounding up twice', () => {
    // Money Pilot owes 11 a week. Monday to Wednesday, then Thursday to Sunday.
    const first = shareOfWeek(11, MONDAY, '2026-12-02')
    const second = shareOfWeek(11, '2026-12-03', SUNDAY)
    expect(first + second).toBe(11)
    // A campaign owing one a day needs one a day.
    expect(shareOfWeek(7, MONDAY, MONDAY)).toBe(1)
    expect(shareOfWeek(21, MONDAY, '2026-12-02')).toBe(9)
  })

  it('is nothing for a campaign that owes nothing, or days the wrong way round', () => {
    expect(shareOfWeek(0, MONDAY, SUNDAY)).toBe(0)
    expect(shareOfWeek(28, SUNDAY, MONDAY)).toBe(0)
  })
})

describe('a new batch', () => {
  it('starts each campaign at its share, leaves Nansen out for the owner only, and keeps a 0 from the last batch', async () => {
    const pumpfun = await campaign('Pumpfun', 28)
    const nansen = await campaign('Nansen', 175)
    const vaza = await campaign('Vaza', 14)
    const campaigns = await adapter.listCampaigns()

    const rows = (isOwner: boolean, lastBatchMarks: BatchMark[] = []) =>
      planRows({ campaigns, accounts: [], firstDay: MONDAY, lastDay: SUNDAY, lastBatchMarks, isOwner })

    const owner = rows(true)
    expect(owner.find((r) => r.campaign.id === pumpfun.id)).toMatchObject({ owes: 28, videos: 28, leftOut: null })
    expect(owner.find((r) => r.campaign.id === nansen.id)).toMatchObject({ owes: 175, videos: 0, leftOut: 'cutter_batch' })
    // A student films theirs.
    expect(rows(false).find((r) => r.campaign.id === nansen.id)).toMatchObject({ videos: 175, leftOut: null })

    // Vaza was 0 in his last batch, so it starts at 0 again.
    const last = await adapter.startBatch({
      first_day: '2026-11-23',
      last_day: '2026-11-29',
      plan: [
        { campaign_id: pumpfun.id, videos: 28 },
        { campaign_id: vaza.id, videos: 0 },
      ],
    })
    const again = rows(true, await adapter.listBatchMarks(last.id))
    expect(again.find((r) => r.campaign.id === vaza.id)).toMatchObject({ owes: 14, videos: 0, leftOut: 'last_batch' })
    expect(again.find((r) => r.campaign.id === pumpfun.id)).toMatchObject({ videos: 28 })
  })

  it('lists no archived campaign', async () => {
    const gone = await campaign('Old', 7)
    await adapter.archiveCampaign(gone.id)
    const rows = planRows({
      campaigns: await adapter.listCampaigns(),
      accounts: [],
      firstDay: MONDAY,
      lastDay: SUNDAY,
      lastBatchMarks: [],
      isOwner: true,
    })
    expect(rows.map((r) => r.campaign.name)).not.toContain('Old')
  })
})

describe('a batch in progress', () => {
  async function started() {
    const pumpfun = await campaign('Pumpfun', 28)
    const vaza = await campaign('Vaza', 14)
    const nansen = await campaign('Nansen', 175)
    const batch = await adapter.startBatch({
      first_day: MONDAY,
      last_day: SUNDAY,
      plan: [
        { campaign_id: vaza.id, videos: 14 },
        { campaign_id: pumpfun.id, videos: 28 },
        { campaign_id: nansen.id, videos: 0 },
      ],
    })
    return { batch, pumpfun, vaza, nansen }
  }

  it('is saved and queued: the batch and one planned mark a campaign, in the order he saw them', async () => {
    const { batch, pumpfun, vaza } = await started()
    expect(await queued('batches')).toHaveLength(1)
    expect(await queued('batch_marks')).toHaveLength(3)

    const marks = await adapter.listBatchMarks(batch.id)
    const rows = batchRows(marks, await adapter.listCampaigns())
    // Nansen at 0 is not a row; the order is the order they were put in.
    expect(rows.map((r) => r.campaign.id)).toEqual([vaza.id, pumpfun.id])
    expect(batchTotals(rows)).toEqual({ planned: 42, filmed: 0, edited: 0, done: false })
  })

  it('counts +1s and amounts, and refuses more than there is to film or edit', async () => {
    const { batch, pumpfun } = await started()
    const press = (stage: 'filmed' | 'edited' | 'planned', videos: number) =>
      adapter.markBatch({ batch_id: batch.id, campaign_id: pumpfun.id, stage, videos })

    await press('filmed', 1)
    await press('filmed', 1)
    await press('filmed', 20)
    await expect(press('filmed', 7)).rejects.toThrow(DataError)
    await expect(press('edited', 23)).rejects.toThrow(DataError)
    await press('edited', 22)
    // Down to what is filmed, never below it.
    await expect(press('planned', -7)).rejects.toThrow(DataError)
    await press('planned', -6)

    const tally = tallies(await adapter.listBatchMarks(batch.id)).get(pumpfun.id)
    expect(tally).toEqual({ planned: 22, filmed: 22, edited: 22 })
  })

  it('undoes his presses newest first, as marks that name them, and nothing when there is none', async () => {
    const { batch, pumpfun, vaza } = await started()
    expect(await adapter.undoBatchPress(batch.id)).toBeNull()

    await adapter.markBatch({ batch_id: batch.id, campaign_id: pumpfun.id, stage: 'filmed', videos: 5 })
    const edited = await adapter.markBatch({ batch_id: batch.id, campaign_id: pumpfun.id, stage: 'edited', videos: 2 })
    await adapter.markBatch({ batch_id: batch.id, campaign_id: vaza.id, stage: 'filmed', videos: 1 })

    const first = await adapter.undoBatchPress(batch.id)
    expect(first).toMatchObject({ campaign_id: vaza.id, stage: 'filmed', videos: -1 })
    const second = await adapter.undoBatchPress(batch.id)
    expect(second).toMatchObject({ undoes: edited.id, stage: 'edited', videos: -2 })

    const marks = await adapter.listBatchMarks(batch.id)
    expect(tallies(marks).get(pumpfun.id)).toEqual({ planned: 28, filmed: 5, edited: 0 })
    expect(tallies(marks).get(vaza.id)).toEqual({ planned: 14, filmed: 0, edited: 0 })
    expect(lastPress(marks)).toMatchObject({ campaign_id: pumpfun.id, stage: 'filmed', videos: 5 })
    // Nothing is deleted: every press and every undo is a row.
    expect(marks).toHaveLength(3 + 3 + 2)
  })

  it('is done when every campaign in it has all its videos edited', async () => {
    const { batch, pumpfun, vaza } = await started()
    for (const [c, n] of [
      [pumpfun.id, 28],
      [vaza.id, 14],
    ] as const) {
      await adapter.markBatch({ batch_id: batch.id, campaign_id: c, stage: 'filmed', videos: n })
      await adapter.markBatch({ batch_id: batch.id, campaign_id: c, stage: 'edited', videos: n })
    }
    const rows = batchRows(await adapter.listBatchMarks(batch.id), await adapter.listCampaigns())
    expect(batchTotals(rows)).toEqual({ planned: 42, filmed: 42, edited: 42, done: true })
  })

  it('ends early or on its own after its last day, and starting another ends the open one', async () => {
    // startBatch ends a batch still open today, by the real clock: the day
    // has to be inside the first one. Only Date, so IndexedDB keeps running.
    vi.useFakeTimers({ toFake: ['Date'], now: new Date(2026, 11, 3, 12) })
    onTestFinished(() => void vi.useRealTimers())
    const { batch, pumpfun } = await started()
    expect(openBatch(await adapter.listBatches(), SUNDAY)?.id).toBe(batch.id)
    // The day after its last day it is over without anything being written.
    expect(openBatch(await adapter.listBatches(), '2026-12-07')).toBeNull()

    const next = await adapter.startBatch({ first_day: '2026-12-03', last_day: '2026-12-09', plan: [{ campaign_id: pumpfun.id, videos: 28 }] })
    const all = await adapter.listBatches()
    expect(all.find((b) => b.id === batch.id)?.ended_at).not.toBeNull()
    expect(openBatch(all, '2026-12-03')?.id).toBe(next.id)

    const ended = await adapter.endBatch(next.id)
    expect(ended.ended_at).not.toBeNull()
    expect(openBatch(await adapter.listBatches(), '2026-12-03')).toBeNull()
    await expect(adapter.markBatch({ batch_id: next.id, campaign_id: pumpfun.id, stage: 'filmed', videos: 1 })).rejects.toThrow(DataError)
  })

  it('never touches a video', async () => {
    const { batch, pumpfun } = await started()
    await adapter.markBatch({ batch_id: batch.id, campaign_id: pumpfun.id, stage: 'filmed', videos: 3 })
    await adapter.markBatch({ batch_id: batch.id, campaign_id: pumpfun.id, stage: 'edited', videos: 3 })
    expect(await adapter.listVideos()).toHaveLength(0)
    expect(await queued('videos')).toHaveLength(0)
  })
})

describe('which batch', () => {
  const batch = (over: Partial<Batch>): Batch => ({
    id: crypto.randomUUID(),
    user_id: USER,
    first_day: MONDAY,
    last_day: SUNDAY,
    ended_at: null,
    created_at: '2026-11-30T08:00:00.000Z',
    updated_at: '2026-11-30T08:00:00.000Z',
    ...over,
  })

  it('is the newest one not ended and not past its last day', () => {
    const older = batch({ created_at: '2026-11-30T08:00:00.000Z' })
    const newer = batch({ created_at: '2026-11-30T09:00:00.000Z' })
    expect(openBatch([older, newer], MONDAY)).toBe(newer)
    expect(openBatch([older, { ...newer, ended_at: '2026-11-30T10:00:00Z' }], MONDAY)).toBe(older)
    // Set up the night before: tomorrow's batch is already the open one.
    expect(openBatch([batch({ first_day: '2026-12-01' })], MONDAY)).not.toBeNull()
  })

  it('keeps rows out that point at a campaign that is gone', () => {
    const mark: BatchMark = {
      id: crypto.randomUUID(),
      user_id: USER,
      batch_id: 'b',
      campaign_id: 'gone',
      stage: 'planned',
      videos: 7,
      undoes: null,
      made_at: '2026-11-30T08:00:00.000Z',
      updated_at: '2026-11-30T08:00:00.000Z',
    }
    expect(batchRows([mark], [] as Campaign[])).toEqual([])
  })
})
