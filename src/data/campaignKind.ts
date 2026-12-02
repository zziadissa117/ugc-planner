// What kind of campaign it is (campaigns.kind): "some brands are Trybe, some
// are media maxing. If they are Trybe there are no accounts to add."
//
// A Trybe campaign's videos are sent to the brand - no account, nothing to
// post - so it is never asked for accounts, never told to add them, has no
// boxes on POST and owes nothing under Going out. He says which kind it is;
// a campaign with no accounts is not taken to be Trybe.

import type { Campaign, CampaignKind } from './schema'

export const CAMPAIGN_KINDS: readonly { id: CampaignKind; label: string; detail: string }[] = [
  { id: 'media_maxing', label: 'Media maxing', detail: 'Posted on your accounts' },
  { id: 'trybe', label: 'Trybe', detail: 'Sent to the brand, no accounts' },
]

/** True for a Trybe campaign. A row from before the column existed arrives
 *  without it, and every campaign then was media maxing. */
export function isTrybe(campaign: Pick<Campaign, 'kind'>): boolean {
  return campaign.kind === 'trybe'
}
