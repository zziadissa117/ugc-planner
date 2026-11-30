// The v15 upgrade: batches and batch_marks arrive as new, empty tables. A
// store at v14 opens with everything it had, and a batch can be started on it
// straight away, queued for the server like any other write.

import 'fake-indexeddb/auto'
import Dexie from 'dexie'
import { IDBFactory } from 'fake-indexeddb'
import { beforeEach, describe, expect, it } from 'vitest'

import { LocalAdapter, localToday } from './LocalAdapter'
import { LocalDatabase, MIRRORED_TABLES, PULL_ONLY_TABLES } from './db'

const USER = '11111111-1111-4111-8111-111111111111'
let name: string

beforeEach(() => {
  indexedDB = new IDBFactory()
  name = `upgrade-v15-${crypto.randomUUID()}`
})

/** The store exactly as v14 left it. */
function openV14(): Dexie {
  const db = new Dexie(name)
  db.version(14).stores({
    campaigns: 'id, user_id, is_active, name',
    campaign_accounts: 'id, user_id, campaign_id, &[campaign_id+platform], [user_id+status], status',
    campaign_documents: 'id, campaign_id, kind',
    campaign_fields: 'id, campaign_id, &[campaign_id+field_key], source',
    campaign_angles: 'id, campaign_id, is_verified, sort_order',
    campaign_hooks: 'id, campaign_id, angle_id, [campaign_id+used_at], used_at',
    campaign_rules: 'id, campaign_id, sort_order',
    videos: 'id, campaign_id, phase, [campaign_id+phase], owed_for_date, kind',
    video_posts: 'id, video_id, &[video_id+platform], &[video_id+account_id], account_id',
    phase_events: '++id, &client_id, video_id, [video_id+occurred_at], to_phase, occurred_at, work_session_id',
    work_sessions: 'id, user_id, campaign_id, [campaign_id+started_at], [user_id+started_at], started_at',
    warmup_events: '++id, &client_id, campaign_id, account_id, [campaign_id+occurred_at], [account_id+occurred_at], occurred_at',
    bonus_tiers: 'id, campaign_id, &[campaign_id+threshold_views]',
    bonus_claims: 'id, video_id, &[video_id+bonus_tier_id]',
    time_estimates: 'id, &[user_id+setup], setup',
    user_settings: 'user_id',
    _outbox: '++id, queued_at, table_name',
    earnings_events: 'id, campaign_id, video_id, earned_on, reverses_id',
    campaign_payouts: 'id, campaign_id, &[campaign_id+due_date]',
    side_income: 'id, user_id, earned_on',
    plan_blocks: 'id, user_id',
    trybe_videos: 'id, user_id, made_at',
    ideate_notes: 'id, user_id, campaign_id, account_id, week_start, [campaign_id+week_start]',
    coach_notes: 'id, user_id, campaign_id, created_at',
  })
  return db
}

const stamp = new Date().toISOString()

describe('a v14 store opened by v15', () => {
  it('keeps every row it had and gains batches and batch_marks, empty and synced', async () => {
    const v14 = openV14()
    await v14.open()
    const campaignId = crypto.randomUUID()
    await v14.table('campaigns').add({
      id: campaignId, user_id: USER, name: 'Pumpfun', company: null, is_active: true, approval_mode: 'none',
      default_setup: 'face', daily_post_quota: 4, posts_per_week: 28, pay_per_video_cents: 3500, cycle_size: null,
      opening_post_count: 0, brief_is_incomplete: false, created_at: stamp, updated_at: stamp,
    })
    v14.close()

    const db = new LocalDatabase(name)
    await db.open()
    expect(db.verno).toBeGreaterThanOrEqual(15)
    expect(await db.campaigns.get(campaignId)).toMatchObject({ name: 'Pumpfun' })
    expect(await db.batches.count()).toBe(0)
    expect(MIRRORED_TABLES).toEqual(expect.arrayContaining(['batches', 'batch_marks']))
    expect(PULL_ONLY_TABLES.has('batches') || PULL_ONLY_TABLES.has('batch_marks')).toBe(false)

    const adapter = new LocalAdapter(db, USER)
    const today = localToday()
    const batch = await adapter.startBatch({ first_day: today, last_day: today, plan: [{ campaign_id: campaignId, videos: 4 }] })
    expect(await adapter.listBatchMarks(batch.id)).toHaveLength(1)
    const queued = (await adapter.listPendingWrites()).map((w) => w.table_name)
    expect(queued).toEqual(['batches', 'batch_marks'])
    expect((await adapter.exportAll()).batch_marks).toHaveLength(1)
  })
})
