// "Some brands are Trybe, some are media maxing. If they are Trybe there are
// no accounts to add." A Trybe campaign is never on POST, never owes anything
// under Going out, and is never told to add accounts. He says which it is.

import 'fake-indexeddb/auto'
import { IDBFactory } from 'fake-indexeddb'
import { beforeEach, describe, expect, it } from 'vitest'

import { isTrybe } from './campaignKind'
import { goingOutRows } from './goingOut'
import { LocalDatabase } from './local/db'
import { LocalAdapter } from './local/LocalAdapter'
import { boardsForToday, tallyBoards } from './posting'
import type { Campaign } from './schema'
import { campaignEarnings, campaignsWithoutRate, payTerms, totalEarnings } from '../money'

const USER = '11111111-1111-4111-8111-111111111111'
let adapter: LocalAdapter

beforeEach(async () => {
  indexedDB = new IDBFactory()
  const db = new LocalDatabase(`campaign-kind-${crypto.randomUUID()}`)
  adapter = new LocalAdapter(db, USER)
  await db.open()
})

const make = (name: string, extra: Partial<Campaign> = {}) =>
  adapter.createCampaign({
    name,
    company: null,
    default_setup: 'face',
    pay_per_video_cents: 2000,
    cycle_size: null,
    posts_per_week: 7,
    ...extra,
  })

describe('a campaign kind', () => {
  it('is media maxing unless he says Trybe, and a row from before the column is media maxing', async () => {
    expect((await make('Pump')).kind).toBe('media_maxing')
    expect((await make('Brand', { kind: 'trybe' })).kind).toBe('trybe')
    expect(isTrybe({} as Campaign)).toBe(false)
  })

  it('is not guessed from a campaign having no accounts', async () => {
    const none = await make('No accounts yet')
    expect(isTrybe(none)).toBe(false)
    // Still on POST, saying "add one".
    expect(boardsForToday([none], [], [], []).map((b) => b.campaign.name)).toEqual(['No accounts yet'])
  })
})

describe('a Trybe campaign', () => {
  it('is not on POST and owes nothing there', async () => {
    const trybe = await make('Brand', { kind: 'trybe' })
    const pump = await make('Pump')
    const tiktok = await adapter.addCampaignAccount({ campaign_id: pump.id, platform: 'TikTok', handle: '@me', status: 'ready' })
    const boards = boardsForToday([trybe, pump], [tiktok], [], [])
    expect(boards.map((b) => b.campaign.name)).toEqual(['Pump'])
    expect(tallyBoards(boards).owed).toBe(1)
  })

  it('owes nothing under Going out', async () => {
    const trybe = await make('Brand', { kind: 'trybe' })
    const pump = await make('Pump')
    const rows = goingOutRows({
      posts: [],
      campaigns: [trybe, pump],
      accounts: [],
      span: 'today',
      from: new Date(2026, 11, 2),
      to: new Date(2026, 11, 3),
    })
    expect(rows.map((r) => r.name)).toEqual(['Pump'])
  })
})

describe('base UGC and a retainer', () => {
  it('are posted on his accounts, like media maxing', async () => {
    const base = await make('Base brand', { kind: 'base' })
    const retainer = await make('Pump', { kind: 'retainer' })
    const boards = boardsForToday([base, retainer], [], [], [])
    expect(boards.map((b) => b.campaign.name).sort()).toEqual(['Base brand', 'Pump'])
  })

  it('pays a retainer the month he typed', async () => {
    const pump = await make('Pump', { kind: 'retainer', pay_per_video_cents: null, monthly_pay_override_cents: 150000 })
    expect(campaignEarnings(pump)).toEqual({ dayCents: 5000, weekCents: 35000, monthCents: 150000 })
    expect(payTerms(pump)).toBe('$1500.00 a month')
  })

  it('never works a retainer out from a rate: with no month it is not saved yet, not posts x rate', async () => {
    const pump = await make('Pump', { kind: 'retainer', pay_per_video_cents: 2000 })
    expect(campaignEarnings(pump)).toBeNull()
    expect(payTerms(pump)).toBeNull()
    expect(totalEarnings([pump]).monthCents).toBe(0)
    expect(campaignsWithoutRate([pump]).map((c) => c.name)).toEqual(['Pump'])
  })
})
