// How a campaign pays - "Base, CPM, % of ad spend or % of GMV, Base + CPM",
// at his request (campaigns.pay_model, cpm_cents, share_bps).
//
// Only one part of any of these is known when he ticks a post: the fixed
// amount per video, for Base and Base + CPM. What views, ad spend or sales
// come to is known later, from the brand, so it is never guessed here: the
// money everywhere is the fixed part, and a campaign paid on results counts
// in the totals only through his own month (monthly_pay_override_cents).
//
// The amounts not in use for the kind chosen stay on the row (switching back
// brings them back) and nothing reads them: baseRateCents is the one door to
// the per-video rate for every money calculation.

import { plainNumber } from './campaignFields'
import type { Campaign, PayModel } from './schema'

export interface PayModelOption {
  id: PayModel
  label: string
  /** What it means, for the little "i" beside it. */
  means: string
}

export const PAY_MODELS: readonly PayModelOption[] = [
  {
    id: 'base',
    label: 'Base',
    means: 'A fixed amount for every video you post, whatever views it gets.',
  },
  {
    id: 'cpm',
    label: 'CPM',
    means:
      'Paid on views: a set amount for every 1,000 views your videos get. CPM is "cost per mille", per thousand. $2 CPM and 50,000 views pays $100.',
  },
  {
    id: 'ad_spend',
    label: '% of ad spend',
    means:
      'A share of what the brand spends running your videos as ads. They put $1,000 behind your video and you get 10%: $100.',
  },
  {
    id: 'gmv',
    label: '% of GMV',
    means:
      'A share of the sales your videos bring in. GMV (gross merchandise value) is the total value of what sells, before fees and returns. $5,000 in sales at 10% pays $500.',
  },
  {
    id: 'base_cpm',
    label: 'Base + CPM',
    means:
      'A fixed amount for every video, plus a set amount for every 1,000 views on top. $20 a video and $1 CPM, with 30,000 views: $50.',
  },
]

/** The kind of pay, 'base' for a row from before the column existed: a
 *  campaign pulled from a server that had not run migration 0030 arrives
 *  without the field, and every campaign then was paid per video. */
export function payModelOf(campaign: Pick<Campaign, 'pay_model'>): PayModel {
  return campaign.pay_model ?? 'base'
}

/** Whether the deal pays a fixed amount per video. */
export function hasBasePay(campaign: Pick<Campaign, 'pay_model'>): boolean {
  const model = payModelOf(campaign)
  return model === 'base' || model === 'base_cpm'
}

/** Whether the deal pays per 1,000 views. */
export function hasCpm(campaign: Pick<Campaign, 'pay_model'>): boolean {
  const model = payModelOf(campaign)
  return model === 'cpm' || model === 'base_cpm'
}

/** Whether the deal is a percentage of ad spend or of GMV. */
export function isShare(campaign: Pick<Campaign, 'pay_model'>): boolean {
  const model = payModelOf(campaign)
  return model === 'ad_spend' || model === 'gmv'
}

/** Whether part of what the deal pays depends on views, ad spend or sales. */
export function paysOnResults(campaign: Pick<Campaign, 'pay_model'>): boolean {
  return payModelOf(campaign) !== 'base'
}

/** The fixed pay per video, or null: none saved yet, or a deal with no fixed
 *  part at all (CPM only, a share of ad spend or GMV). Every money
 *  calculation reads the per-video rate through here. */
export function baseRateCents(campaign: Pick<Campaign, 'pay_model' | 'pay_per_video_cents'>): number | null {
  return hasBasePay(campaign) ? campaign.pay_per_video_cents : null
}

/** "10", "10%", "12.5" or "12,5" as hundredths of a percent (1000, 1250), or
 *  null for anything that is not a percentage from 0 to 100. */
export function parsePercentToBps(input: string): number | null {
  const trimmed = plainNumber(input.trim().replace(/\s*%$/, ''))
  if (!/^\d+(\.\d{1,2})?$/.test(trimmed)) return null
  const [whole, fraction = ''] = trimmed.split('.')
  const bps = Number(whole) * 100 + Number(fraction.padEnd(2, '0'))
  return Number.isSafeInteger(bps) && bps <= 10_000 ? bps : null
}

/** 1000 as "10%", 1250 as "12.5%". */
export function formatBps(bps: number): string {
  const whole = Math.floor(bps / 100)
  const fraction = String(bps % 100).padStart(2, '0').replace(/0+$/, '')
  return `${whole}${fraction ? `.${fraction}` : ''}%`
}

/** For an input: 1250 as "12.5". */
export function bpsToPercentInput(bps: number): string {
  return formatBps(bps).slice(0, -1)
}

/** What a share is of, in a few words. */
export function shareOf(campaign: Pick<Campaign, 'pay_model'>): string {
  return payModelOf(campaign) === 'gmv' ? 'GMV' : 'ad spend'
}
