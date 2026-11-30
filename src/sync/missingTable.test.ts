// A build can reach the live site before the owner has pasted its migration
// into the SQL editor. For the newest tables only (MAY_BE_MISSING_ON_SERVER -
// batches and batch_marks), "no such table" must not stop the sync: the pull
// skips them, and their writes wait in the outbox, at no cost, while
// everything queued behind them still goes up. For any other table it is a
// real fault and stays one.

import 'fake-indexeddb/auto'
import type { SupabaseClient } from '@supabase/supabase-js'
import { IDBFactory } from 'fake-indexeddb'
import { beforeEach, describe, expect, it } from 'vitest'

import type { PendingWrite } from '../data'
import { LocalDatabase } from '../data/local/db'
import { LocalAdapter, localToday } from '../data/local/LocalAdapter'
import { drainOutbox, pullChanges } from './engine'
import { SupabaseSyncTarget, isMissingTable } from './supabaseTarget'

const USER = '11111111-1111-4111-8111-111111111111'
let adapter: LocalAdapter

beforeEach(async () => {
  indexedDB = new IDBFactory()
  const db = new LocalDatabase(`missing-table-${crypto.randomUUID()}`)
  adapter = new LocalAdapter(db, USER)
  await db.open()
})

/** A Supabase client whose project lacks `missing`, answering as PostgREST
 *  does: PGRST205 for a table its schema does not have. */
function projectWithout(missing: ReadonlySet<string>): SupabaseClient {
  const answer = (table: string) =>
    missing.has(table)
      ? { code: 'PGRST205', message: `Could not find the table 'public.${table}' in the schema cache` }
      : null
  return {
    from(table: string) {
      const error = answer(table)
      const query = {
        gt: () => query,
        eq: () => query,
        order: async () => ({ data: error ? null : [], error }),
        maybeSingle: async () => ({ data: null, error }),
      }
      return {
        upsert: async () => ({ error }),
        insert: async () => ({ error }),
        delete: () => ({ eq: async () => ({ error }) }),
        select: () => query,
      }
    },
  } as unknown as SupabaseClient
}

const write = (table: PendingWrite['table_name']): PendingWrite =>
  ({ id: 1, table_name: table, row_id: 'r', op: 'insert', payload: { id: 'r' }, queued_at: '', attempts: 0, last_error: null }) as PendingWrite

describe('a table the server does not have yet', () => {
  it('is told apart from every other error', () => {
    expect(isMissingTable({ code: 'PGRST205', message: '' })).toBe(true)
    expect(isMissingTable({ code: '42P01', message: 'relation "batches" does not exist' })).toBe(true)
    expect(isMissingTable({ code: '42703', message: 'column "x" does not exist' })).toBe(false)
  })

  it('makes a batch write wait, but stays a fault for any older table', async () => {
    const target = new SupabaseSyncTarget(projectWithout(new Set(['batches', 'batch_marks', 'campaigns'])))
    expect(await target.push(write('batches'))).toMatchObject({ status: 'not_on_server' })
    expect(await target.push(write('batch_marks'))).toMatchObject({ status: 'not_on_server' })
    expect(await target.push(write('campaigns'))).toMatchObject({ status: 'unavailable' })
  })

  it('is skipped by the pull, which still brings everything else down', async () => {
    const ok = await pullChanges(adapter, new SupabaseSyncTarget(projectWithout(new Set(['batches', 'batch_marks']))), null)
    expect(ok.serverTime).not.toBeNull()
    await expect(
      pullChanges(adapter, new SupabaseSyncTarget(projectWithout(new Set(['campaigns']))), null),
    ).rejects.toThrow(/Pulling campaigns failed/)
  })

  it('holds its writes at no cost while the rest of the queue goes up', async () => {
    const campaign = await adapter.createCampaign({
      name: 'Pumpfun',
      company: null,
      default_setup: 'face',
      posts_per_week: 28,
      pay_per_video_cents: 1000,
      cycle_size: null,
    })
    const today = localToday()
    await adapter.startBatch({ first_day: today, last_day: today, plan: [{ campaign_id: campaign.id, videos: 4 }] })
    // Something queued after the batch, which must not wait behind it.
    await adapter.updateCampaign(campaign.id, { name: 'Pump.fun' })

    const report = await drainOutbox(adapter, new SupabaseSyncTarget(projectWithout(new Set(['batches', 'batch_marks']))))
    const left = await adapter.listPendingWrites()
    expect(left.map((w) => w.table_name).sort()).toEqual(['batch_marks', 'batches'])
    expect(left.every((w) => w.attempts === 0)).toBe(true)
    expect(report.applied).toBe(2)
  })
})
