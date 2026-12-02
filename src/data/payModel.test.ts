// How a campaign pays: Base, CPM, % of ad spend, % of GMV, Base + CPM. Only a
// fixed pay per video is ever money the app works out; what views, ad spend
// or sales come to is never guessed.

import 'fake-indexeddb/auto'
import { IDBFactory } from 'fake-indexeddb'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import {
  campaignsPaidOnResults,
  campaignsWithoutRate,
  payTerms,
  resultsTerms,
  totalEarnings,
  weeklyEarningsCents,
} from '../money'
import { LocalDatabase } from './local/db'
import { LocalAdapter } from './local/LocalAdapter'
import {
  PAY_MODELS,
  baseRateCents,
  bpsToPercentInput,
  formatBps,
  parsePercentToBps,
  payModelOf,
} from './payModel'
import { buildBoard, markPosted } from './posting'
import type { Campaign, CampaignAccount } from './schema'

const USER = '11111111-1111-4111-8111-111111111111'
let adapter: LocalAdapter

beforeEach(async () => {
  vi.useFakeTimers({ toFake: ['Date'] })
  vi.setSystemTime(new Date(2026, 11, 2, 12))
  indexedDB = new IDBFactory()
  const db = new LocalDatabase(`pay-model-${crypto.randomUUID()}`)
  adapter = new LocalAdapter(db, USER)
  await db.open()
})

afterEach(() => {
  vi.useRealTimers()
})

async function campaignWith(overrides: Partial<Campaign>) {
  const campaign = await adapter.createCampaign({
    name: 'Vaza',
    company: null,
    default_setup: 'face',
    pay_per_video_cents: 3500,
    cycle_size: null,
    posts_per_week: 7,
    ...overrides,
  })
  const account = await adapter.addCampaignAccount({
    campaign_id: campaign.id,
    platform: 'TikTok',
    handle: '@me',
    status: 'ready',
  })
  return { campaign, accounts: [account] as CampaignAccount[] }
}

async function tick(campaign: Campaign, account: CampaignAccount) {
  const videos = await adapter.listVideos({ campaignId: campaign.id })
  const posts = (await Promise.all(videos.map((v) => adapter.listVideoPosts(v.id)))).flat()
  const accounts = await adapter.listCampaignAccounts(campaign.id)
  const fresh = (await adapter.getCampaign(campaign.id)) as Campaign
  await markPosted(adapter, buildBoard(fresh, accounts, videos, posts), account, 0, videos)
}

describe('the five kinds', () => {
  it('are Base, CPM, % of ad spend, % of GMV and Base + CPM, each saying what it means', () => {
    expect(PAY_MODELS.map((m) => m.label)).toEqual(['Base', 'CPM', '% of ad spend', '% of GMV', 'Base + CPM'])
    for (const model of PAY_MODELS) expect(model.means.length).toBeGreaterThan(20)
  })

  it('reads a campaign from before the column as Base', () => {
    expect(payModelOf({} as Campaign)).toBe('base')
    expect(baseRateCents({ pay_per_video_cents: 3500 } as Campaign)).toBe(3500)
  })

  it('starts every new campaign as Base, with nothing else saved', async () => {
    const { campaign } = await campaignWith({})
    expect(campaign).toMatchObject({ pay_model: 'base', cpm_cents: null, share_bps: null })
  })
})

describe('a percentage', () => {
  it('is kept as hundredths of a percent, a whole number', () => {
    expect(parsePercentToBps('10')).toBe(1000)
    expect(parsePercentToBps('10%')).toBe(1000)
    expect(parsePercentToBps('12.5')).toBe(1250)
    expect(parsePercentToBps('12,5')).toBe(1250)
    expect(parsePercentToBps('100')).toBe(10_000)
    expect(parsePercentToBps('0')).toBe(0)
  })

  it('refuses anything that is not one', () => {
    for (const bad of ['', 'ten', '101', '12.345', '-5', '1 0']) expect(parsePercentToBps(bad)).toBeNull()
  })

  it('reads back the way it was typed', () => {
    expect(formatBps(1000)).toBe('10%')
    expect(formatBps(1250)).toBe('12.5%')
    expect(formatBps(1205)).toBe('12.05%')
    expect(bpsToPercentInput(1250)).toBe('12.5')
  })
})

describe('what a tick earns', () => {
  it('is nothing on a CPM deal, even with a pay per video left from when it was Base', async () => {
    const { campaign, accounts } = await campaignWith({ pay_model: 'cpm', cpm_cents: 200 })
    await tick(campaign, accounts[0])
    expect(await adapter.listEarningsEvents()).toEqual([])
    const [video] = await adapter.listVideos({ campaignId: campaign.id })
    expect(video.rate_snapshot_cents).toBeNull()
  })

  it('is nothing on a share of ad spend or GMV', async () => {
    for (const pay_model of ['ad_spend', 'gmv'] as const) {
      const { campaign, accounts } = await campaignWith({ pay_model, share_bps: 1000 })
      await tick(campaign, accounts[0])
    }
    expect(await adapter.listEarningsEvents()).toEqual([])
  })

  it('is the fixed part on Base + CPM', async () => {
    const { campaign, accounts } = await campaignWith({ pay_model: 'base_cpm', cpm_cents: 100 })
    await tick(campaign, accounts[0])
    expect((await adapter.listEarningsEvents()).map((e) => e.amount_cents)).toEqual([3500])
  })

  it('does not change what was earned when the kind changes', async () => {
    const { campaign, accounts } = await campaignWith({})
    await tick(campaign, accounts[0])
    await adapter.updateCampaign(campaign.id, { pay_model: 'cpm', cpm_cents: 200 })
    expect((await adapter.listEarningsEvents()).map((e) => e.amount_cents)).toEqual([3500])
  })
})

describe('the money on the screens', () => {
  it('counts only the fixed part, and never guesses the rest', async () => {
    const base = (await campaignWith({ name: 'Base' })).campaign
    const cpm = (await campaignWith({ name: 'CPM', pay_model: 'cpm', cpm_cents: 200 })).campaign
    const both = (await campaignWith({ name: 'Both', pay_model: 'base_cpm', pay_per_video_cents: 2000, cpm_cents: 100 })).campaign
    const gmv = (await campaignWith({ name: 'GMV', pay_model: 'gmv', share_bps: 1000 })).campaign

    expect(weeklyEarningsCents(cpm)).toBeNull()
    expect(weeklyEarningsCents(gmv)).toBeNull()
    expect(weeklyEarningsCents(both)).toBe(2000 * 7)
    expect(totalEarnings([base, cpm, both, gmv]).weekCents).toBe(3500 * 7 + 2000 * 7)
  })

  it('names a missing rate apart from pay that depends on results', async () => {
    const unpriced = (await campaignWith({ name: 'Unpriced', pay_per_video_cents: null })).campaign
    const cpm = (await campaignWith({ name: 'CPM', pay_model: 'cpm', cpm_cents: null })).campaign
    const both = (await campaignWith({ name: 'Both', pay_model: 'base_cpm', cpm_cents: 100 })).campaign
    const hisMonth = (await campaignWith({ name: 'Month', pay_model: 'gmv', monthly_pay_override_cents: 100_000 })).campaign

    expect(campaignsWithoutRate([unpriced, cpm, both, hisMonth]).map((c) => c.name)).toEqual(['Unpriced'])
    expect(campaignsPaidOnResults([unpriced, cpm, both, hisMonth]).map((c) => c.name)).toEqual(['CPM', 'Both'])
    // His own month counts, whatever the kind.
    expect(totalEarnings([hisMonth]).monthCents).toBe(100_000)
  })

  it('says each deal in a few words', async () => {
    const say = async (overrides: Partial<Campaign>) => payTerms((await campaignWith(overrides)).campaign)
    expect(await say({})).toBe('$35.00 a post')
    expect(await say({ pay_per_video_cents: null })).toBeNull()
    expect(await say({ pay_model: 'cpm', cpm_cents: 200 })).toBe('$2.00 CPM')
    expect(await say({ pay_model: 'cpm' })).toBe('CPM')
    expect(await say({ pay_model: 'base_cpm', cpm_cents: 150 })).toBe('$35.00 a post + $1.50 CPM')
    expect(await say({ pay_model: 'ad_spend', share_bps: 1000 })).toBe('10% of ad spend')
    expect(await say({ pay_model: 'gmv', share_bps: 1250 })).toBe('12.5% of GMV')
    expect(await say({ pay_model: 'gmv' })).toBe('% of GMV')
    expect(resultsTerms((await campaignWith({})).campaign)).toBeNull()
  })

  it('refuses a share over 100%', async () => {
    await expect(campaignWith({ pay_model: 'gmv', share_bps: 10_001 })).rejects.toThrow(/share_bps/)
  })
})
