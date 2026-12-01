// Bottlenecks (migration 0028): what holds him back, logged at the top of
// TODAY. Solving one dates it; nothing is deleted.

import 'fake-indexeddb/auto'
import { IDBFactory } from 'fake-indexeddb'
import { beforeEach, describe, expect, it } from 'vitest'

import { ConstraintError } from './constraints'
import { DataError, LocalAdapter } from './local/LocalAdapter'
import { LocalDatabase } from './local/db'

const USER = '11111111-1111-4111-8111-111111111111'
let adapter: LocalAdapter

beforeEach(async () => {
  indexedDB = new IDBFactory()
  const db = new LocalDatabase(`bottlenecks-${crypto.randomUUID()}`)
  adapter = new LocalAdapter(db, USER)
  await db.open()
})

const queued = async () => (await adapter.listPendingWrites()).filter((w) => w.table_name === 'bottlenecks')

describe('bottlenecks', () => {
  it('logs one in his own words, trimmed, and queues it', async () => {
    const row = await adapter.addBottleneck('  Hooks are weak on Pumpfun  ')
    expect(row).toMatchObject({ user_id: USER, body: 'Hooks are weak on Pumpfun', solved_at: null })
    expect(await queued()).toHaveLength(1)
  })

  it('refuses an empty one and one over 500 characters', async () => {
    await expect(adapter.addBottleneck('   ')).rejects.toThrow(ConstraintError)
    await expect(adapter.addBottleneck('x'.repeat(501))).rejects.toThrow(ConstraintError)
    expect(await adapter.listBottlenecks()).toHaveLength(0)
  })

  it('solves one and brings it back, keeping it and queueing each change', async () => {
    const first = await adapter.addBottleneck('Editing takes too long')
    await adapter.addBottleneck('Not enough hooks')
    const solved = await adapter.setBottleneckSolved(first.id, true)
    expect(solved.solved_at).not.toBeNull()
    expect((await adapter.listBottlenecks()).map((b) => b.body)).toEqual(['Editing takes too long', 'Not enough hooks'])

    const back = await adapter.setBottleneckSolved(first.id, false)
    expect(back.solved_at).toBeNull()
    expect(await queued()).toHaveLength(4)
    await expect(adapter.setBottleneckSolved('nope', true)).rejects.toThrow(DataError)
  })

  it('goes into the backup', async () => {
    await adapter.addBottleneck('Batch on Monday')
    expect((await adapter.exportAll()).bottlenecks).toHaveLength(1)
  })
})
