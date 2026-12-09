// What kind of campaign it is (campaigns.kind): media maxing, Trybe, base UGC
// or a retainer. "Some brands are Trybe, some are media maxing. If they are
// Trybe there are no accounts to add" - then "what about base and what about
// retainer?"
//
// Trybe is the one kind with no accounts: its videos are sent to the brand,
// so it is never asked for accounts, never told to add them, has no boxes on
// POST and owes nothing under Going out. The other three are posted on his
// accounts. He says which kind it is; a campaign with no accounts is not
// taken to be Trybe.
//
// A retainer pays by the month, not by the video: its pay is the month he
// typed (monthly_pay_override_cents) and is never estimated from a rate. The
// per-video amount on a retainer is only what he wants a tick on POST to
// count for, and is empty until he types one.

import type { Campaign, CampaignKind } from './schema'

export const CAMPAIGN_KINDS: readonly { id: CampaignKind; label: string; detail: string }[] = [
  { id: 'media_maxing', label: 'Media maxing', detail: 'Posted on your accounts' },
  { id: 'trybe', label: 'Trybe', detail: 'Sent to the brand, no accounts' },
  { id: 'base', label: 'Base UGC', detail: 'A fixed amount for every video' },
  { id: 'retainer', label: 'Retainer', detail: 'A fixed amount every month' },
]

/** The kind, media maxing for a row from before the column existed: it
 *  arrives without the field, and every campaign then was media maxing. */
export function kindOf(campaign: Pick<Campaign, 'kind'>): CampaignKind {
  return campaign.kind ?? 'media_maxing'
}

/** True for a Trybe campaign: no accounts, nothing on POST. */
export function isTrybe(campaign: Pick<Campaign, 'kind'>): boolean {
  return kindOf(campaign) === 'trybe'
}

/** True for a campaign paid a fixed amount a month. */
export function isRetainer(campaign: Pick<Campaign, 'kind'>): boolean {
  return kindOf(campaign) === 'retainer'
}
