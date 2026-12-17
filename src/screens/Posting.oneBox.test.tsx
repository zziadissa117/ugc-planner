// One box per video on POST, for people who post with Postiz: "if there is 2
// videos to do, only have 2 buttons and the logos of the platforms it gets
// posted to." A tap ticks every platform through the same writes the
// per-platform boxes make, so a video still earns once.

import 'fake-indexeddb/auto'
import { render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { IDBFactory } from 'fake-indexeddb'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { MemoryRouter } from 'react-router-dom'

import { DataContext } from '../data/context'
import { LocalAdapter } from '../data/local/LocalAdapter'
import { LocalDatabase } from '../data/local/db'
import { buildBoard, markPosted, markSlot, nextOpenSlot, slotState, unmarkSlot } from '../data/posting'
import { ensureTodaysQuota } from '../data/today'
import { localToday } from '../data'
import { postizKeyFrom, postOneBox, rememberPostizKey, setPostOneBox } from '../postOneBox'
import { Posting } from './Posting'

vi.mock('../sync/owner', () => ({ useIsOwner: () => true }))

const USER = '11111111-1111-4111-8111-111111111111'
let adapter: LocalAdapter

beforeEach(async () => {
  indexedDB = new IDBFactory()
  localStorage.clear()
  const db = new LocalDatabase(`post-one-box-${crypto.randomUUID()}`)
  adapter = new LocalAdapter(db, USER)
  await db.open()
})

/** Inflow: $35 a video, two a day, out on Instagram, TikTok and YouTube. */
async function inflow() {
  const campaign = await adapter.createCampaign({
    company: null,
    default_setup: 'face',
    approval_mode: 'none',
    daily_post_quota: 2,
    cycle_size: null,
    name: 'Inflow',
    pay_per_video_cents: 3500,
  })
  const accounts = []
  for (const platform of ['Instagram', 'TikTok', 'YouTube']) {
    accounts.push(await adapter.addCampaignAccount({ campaign_id: campaign.id, platform, handle: '@me', status: 'ready' }))
  }
  return { campaign, accounts }
}

async function board(campaignId: string) {
  const [campaigns, accounts, videos, posts] = await Promise.all([
    adapter.listCampaigns(),
    adapter.listCampaignAccounts(),
    adapter.listVideos(),
    adapter.listAllVideoPosts(),
  ])
  return buildBoard(campaigns.find((c) => c.id === campaignId)!, accounts, videos, posts, localToday())
}

const earned = async () => (await adapter.listEarningsEvents()).reduce((sum, e) => sum + e.amount_cents, 0)

const renderScreen = () =>
  render(
    <DataContext.Provider value={adapter}>
      <MemoryRouter>
        <Posting />
      </MemoryRouter>
    </DataContext.Provider>,
  )

const done = (text: string) => waitFor(() => expect(screen.getByRole('status')).toHaveAccessibleName(text))

describe('whether POST has one box per video', () => {
  it('is off until a Postiz key is known, and a choice in Setup wins either way', () => {
    expect(postOneBox()).toBe(false)
    rememberPostizKey(true)
    expect(postOneBox()).toBe(true)
    setPostOneBox(false)
    expect(postOneBox()).toBe(false)
    rememberPostizKey(false)
    setPostOneBox(true)
    expect(postOneBox()).toBe(true)
  })

  it('takes "no key" from Postiz only when it is sure', () => {
    expect(postizKeyFrom({ connected: true })).toBe(true)
    expect(postizKeyFrom({ connected: true, error: 'Postiz is slow' })).toBe(true)
    expect(postizKeyFrom({ connected: false })).toBe(false)
    expect(postizKeyFrom({ connected: false, error: 'Your saved Postiz key could not be read. Try again.' })).toBeNull()
  })
})

describe('a video box', () => {
  it('is one box per video owed, with the logos of where it goes, and nothing else to tap', async () => {
    await inflow()
    setPostOneBox(true)
    renderScreen()
    await screen.findByText('Inflow')
    const group = within(screen.getByRole('group', { name: 'Inflow' }))
    expect(group.getAllByRole('button', { name: /^Video/ }).map((b) => b.getAttribute('aria-label'))).toEqual([
      'Video 1 of 2: Instagram, TikTok, YouTube',
      'Video 2 of 2: Instagram, TikTok, YouTube',
    ])
    expect(group.getByRole('button', { name: 'Extra video' })).toBeInTheDocument()
    expect(group.queryByRole('button', { name: /post 1 of/ })).toBeNull()
    expect(group.queryByRole('button', { name: /Check all/ })).toBeNull()
  })

  it('ticks every platform in one tap and pays the video once, and takes it all down on the next', async () => {
    const { accounts } = await inflow()
    setPostOneBox(true)
    const user = userEvent.setup()
    renderScreen()
    const first = await screen.findByRole('button', { name: 'Video 1 of 2: Instagram, TikTok, YouTube' })

    await user.click(first)
    await done('1 of 2 posts done today')
    expect(first).toHaveAttribute('aria-pressed', 'true')
    const posts = await adapter.listAllVideoPosts()
    expect(posts.map((p) => p.account_id).sort()).toEqual(accounts.map((a) => a.id).sort())
    expect(new Set(posts.map((p) => p.video_id)).size).toBe(1)
    expect(await earned()).toBe(3500)
    // The box stays where it was.
    expect(screen.getAllByRole('button', { name: /^Video/ })[0]).toBe(first)

    await user.click(first)
    await done('0 of 2 posts done today')
    expect(first).toHaveAttribute('aria-pressed', 'false')
    expect(await adapter.listAllVideoPosts()).toHaveLength(0)
    // Taken back by a reversal, never by removing what was earned.
    expect(await earned()).toBe(0)
    expect((await adapter.listEarningsEvents()).length).toBeGreaterThan(1)
  })

  it('finishes a video that is out on some platforms, still paying it once', async () => {
    const { campaign, accounts } = await inflow()
    await ensureTodaysQuota(adapter)
    await markPosted(adapter, await board(campaign.id), accounts[0], 0, await adapter.listVideos())
    setPostOneBox(true)
    const user = userEvent.setup()
    renderScreen()
    const first = await screen.findByRole('button', { name: 'Video 1 of 2: Instagram, TikTok, YouTube' })
    expect(first).toHaveAttribute('aria-pressed', 'mixed')

    await user.click(first)
    await waitFor(() => expect(first).toHaveAttribute('aria-pressed', 'true'))
    expect(await adapter.listAllVideoPosts()).toHaveLength(3)
    expect(await earned()).toBe(3500)
  })

  it('adds one more beyond what is owed, on every platform, as one video', async () => {
    await inflow()
    setPostOneBox(true)
    const user = userEvent.setup()
    renderScreen()
    await user.click(await screen.findByRole('button', { name: 'Video 1 of 2: Instagram, TikTok, YouTube' }))
    await done('1 of 2 posts done today')
    await user.click(screen.getByRole('button', { name: 'Video 2 of 2: Instagram, TikTok, YouTube' }))
    await done('2 of 2 posts done today')
    await user.click(screen.getByRole('button', { name: 'Extra video' }))
    expect(await screen.findByRole('button', { name: 'Video 3 of 3: Instagram, TikTok, YouTube' })).toHaveAttribute('aria-pressed', 'true')
    const posts = await adapter.listAllVideoPosts()
    expect(posts).toHaveLength(9)
    expect(new Set(posts.map((p) => p.video_id)).size).toBe(3)
    expect(await earned()).toBe(3 * 3500)
  })

  it('never makes more than one video from a tap on the extra box, whatever is open', async () => {
    const { campaign } = await inflow()
    await ensureTodaysQuota(adapter)
    expect(await markSlot(adapter, campaign.id, 2)).toBe(3)
    const posts = await adapter.listAllVideoPosts()
    expect(posts).toHaveLength(3)
    expect(new Set(posts.map((p) => p.video_id)).size).toBe(1)
  })

  it('leaves a bonus-only account out of the box, with its own boxes', async () => {
    const { accounts } = await inflow()
    await adapter.updateCampaignAccount(accounts[2].id, { bonus_only: true })
    setPostOneBox(true)
    const user = userEvent.setup()
    renderScreen()
    const first = await screen.findByRole('button', { name: 'Video 1 of 2: Instagram, TikTok' })
    expect(screen.getByRole('button', { name: 'YouTube post 1 of 2' })).toBeInTheDocument()
    await user.click(first)
    await waitFor(() => expect(first).toHaveAttribute('aria-pressed', 'true'))
    expect((await adapter.listAllVideoPosts()).map((p) => p.platform).sort()).toEqual(['Instagram', 'TikTok'])
  })

  it('is the usual grid with the switch off', async () => {
    await inflow()
    setPostOneBox(false)
    renderScreen()
    await screen.findByText('Inflow')
    expect(screen.queryByRole('button', { name: /^Video/ })).toBeNull()
    expect(screen.getAllByRole('button', { name: /post 1 of 2$/ })).toHaveLength(3)
  })
})

describe('in the store', () => {
  it('ticks and unticks one video on every owed account, and knows the next one open', async () => {
    const { campaign } = await inflow()
    await ensureTodaysQuota(adapter)
    expect(nextOpenSlot(await board(campaign.id))).toBe(0)
    expect(await markSlot(adapter, campaign.id, 0)).toBe(3)
    expect(await markSlot(adapter, campaign.id, 0)).toBe(0)
    const after = await board(campaign.id)
    expect(slotState(after, 0)).toBe('done')
    expect(slotState(after, 1)).toBe('open')
    expect(nextOpenSlot(after)).toBe(1)
    expect(after.doneToday).toBe(1)
    expect(await unmarkSlot(adapter, campaign.id, 0)).toBe(3)
    expect((await board(campaign.id)).doneToday).toBe(0)
  })
})
