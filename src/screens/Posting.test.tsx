// The posting grid.
//
// The three bugs this replaces, all from real use:
//
//   - "Inflow" appearing three times, one card per unposted video, and cards
//     vanishing as they were ticked.
//   - "Nothing ready to post", because he had not pressed FILMED IT inside
//     the app for work he had already filmed, edited and posted elsewhere.
//   - Being held at "1 of 4" because only one video existed in the app.
//
// So: one campaign, one row per platform, one box per deliverable owed today,
// and never a refusal.

import 'fake-indexeddb/auto'
import { render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { IDBFactory } from 'fake-indexeddb'
import { beforeEach, describe, expect, it } from 'vitest'
import { MemoryRouter } from 'react-router-dom'

import { DataContext } from '../data/context'
import { LocalAdapter } from '../data/local/LocalAdapter'
import { LocalDatabase } from '../data/local/db'
import type { Campaign, CampaignAccount } from '../data'
import { Posting } from './Posting'

const USER = '11111111-1111-4111-8111-111111111111'
let adapter: LocalAdapter

beforeEach(async () => {
  indexedDB = new IDBFactory()
  const db = new LocalDatabase(`posting-${crypto.randomUUID()}`)
  adapter = new LocalAdapter(db, USER)
  await db.open()
})

/** Inflow as it really is: $35 a post, one post a day, three platforms. */
async function setUp(
  quota = 1,
  platforms = ['TikTok', 'Instagram', 'YouTube'],
): Promise<{ campaign: Campaign; accounts: CampaignAccount[] }> {
  const campaign = await adapter.createCampaign({
    name: 'Inflow',
    company: 'Inflowpay',
    default_setup: 'face',
    approval_mode: 'none',
    daily_post_quota: quota,
    pay_per_video_cents: 3500,
    cycle_size: null,
  })

  const accounts: CampaignAccount[] = []
  for (const platform of platforms) {
    const account = await adapter.addCampaignAccount({
      campaign_id: campaign.id,
      platform,
      handle: '@michael.financier',
    })
    accounts.push(await adapter.updateCampaignAccount(account.id, { status: 'ready' }))
  }

  return { campaign, accounts }
}

function renderScreen() {
  return render(
    <DataContext.Provider value={adapter}>
      <MemoryRouter>
        <Posting />
      </MemoryRouter>
    </DataContext.Provider>,
  )
}

async function boxes(platform: string) {
  const row = (await screen.findByText(platform)).closest('li')!
  return within(row)
    .getAllByRole('button')
    .filter((button) => button.getAttribute('aria-label')?.includes('post '))
}

describe('the posting grid', () => {
  it('shows one campaign and one row per platform, never one per video', async () => {
    const { campaign } = await setUp()
    // Two videos already finished. The old screen drew a card each and the
    // campaign name three times over.
    for (let i = 0; i < 2; i++) {
      const video = await adapter.createVideo({
        campaign_id: campaign.id,
        setup: 'face',
        angle_id: null,
        script: null,
        blocked_reason: null,
        owed_for_date: null,
        rate_snapshot_cents: null,
        posted_at: null,
      })
      await adapter.advanceVideoPhase(video.id, { session: 'film' })
      await adapter.advanceVideoPhase(video.id, { session: 'edit' })
    }

    renderScreen()

    expect(await screen.findAllByRole('heading', { name: 'Inflow' })).toHaveLength(1)
    for (const platform of ['TikTok', 'Instagram', 'YouTube']) {
      expect(screen.getByText(platform)).toBeInTheDocument()
    }
    // One box per platform, because one post a day is owed.
    expect(await boxes('TikTok')).toHaveLength(1)
  })

  it('reminds him to submit after ticking a post on a campaign that needs it', async () => {
    const user = userEvent.setup()
    const { campaign } = await setUp()
    await adapter.updateCampaign(campaign.id, { needs_submission: true })
    renderScreen()

    await user.click((await boxes('TikTok'))[0])
    expect(await screen.findByRole('alert')).toHaveTextContent('Did you submit your post?')

    await user.click(screen.getByRole('button', { name: 'Done' }))
    expect(screen.queryByRole('alert')).toBeNull()
  })

  it('does not remind him when the campaign does not need it', async () => {
    const user = userEvent.setup()
    await setUp()
    renderScreen()

    await user.click((await boxes('TikTok'))[0])
    await waitFor(async () => {
      expect((await boxes('TikTok'))[0]).toHaveAttribute('aria-pressed', 'true')
    })
    expect(screen.queryByRole('alert')).toBeNull()
  })

  it('lets him put the campaigns in his own order, and go back to best pay', async () => {
    const user = userEvent.setup()
    await setUp()
    const cheap = await adapter.createCampaign({
      name: 'Cheap',
      company: null,
      default_setup: 'face',
      daily_post_quota: 1,
      pay_per_video_cents: 1000,
      cycle_size: null,
    })
    const account = await adapter.addCampaignAccount({ campaign_id: cheap.id, platform: 'TikTok', handle: '@cheap' })
    await adapter.updateCampaignAccount(account.id, { status: 'ready' })
    renderScreen()

    const order = async () =>
      (await screen.findAllByRole('heading', { level: 2 })).map((h) => h.textContent)
    expect(await order()).toEqual(['Inflow', 'Cheap'])

    await user.click(screen.getByRole('button', { name: 'Arrange' }))
    await user.click(await screen.findByRole('button', { name: 'Move Cheap up' }))
    await waitFor(async () => {
      expect((await adapter.getCampaign(cheap.id))?.post_position).toBe(0)
    })
    await user.click(screen.getByRole('button', { name: 'Done' }))
    await waitFor(async () => expect(await order()).toEqual(['Cheap', 'Inflow']))

    await user.click(screen.getByRole('button', { name: 'Arrange' }))
    await user.click(await screen.findByRole('button', { name: 'Go back to best pay first' }))
    await waitFor(() => expect(screen.queryByRole('button', { name: 'Go back to best pay first' })).toBeNull())
    await user.click(screen.getByRole('button', { name: 'Done' }))
    await waitFor(async () => expect(await order()).toEqual(['Inflow', 'Cheap']))
  })

  it('checks every owed box of a campaign in one tap, then the button goes', async () => {
    const user = userEvent.setup()
    await setUp(2, ['TikTok', 'Instagram', 'YouTube'])
    renderScreen()

    await user.click(await screen.findByRole('button', { name: 'Check all 6' }))

    await waitFor(async () => {
      for (const platform of ['TikTok', 'Instagram', 'YouTube']) {
        for (const box of await boxes(platform)) expect(box).toHaveAttribute('aria-pressed', 'true')
      }
    })
    expect(screen.queryByRole('button', { name: /Check all/ })).toBeNull()
    expect(await screen.findByText('2 of 2 today')).toBeInTheDocument()
  })

  it('unchecks every tick on a second tap, and only asks on the first', async () => {
    const user = userEvent.setup()
    await setUp(2, ['TikTok', 'Instagram', 'YouTube'])
    renderScreen()
    await user.click(await screen.findByRole('button', { name: 'Check all 6' }))
    const uncheck = await screen.findByRole('button', { name: 'Uncheck all 6' })

    await user.click(uncheck)
    // One tap only asks - nothing has come down.
    expect(await screen.findByRole('button', { name: 'Tap again to uncheck 6' })).toBeInTheDocument()
    expect((await boxes('TikTok'))[0]).toHaveAttribute('aria-pressed', 'true')

    await user.click(screen.getByRole('button', { name: 'Tap again to uncheck 6' }))
    await waitFor(async () => {
      for (const platform of ['TikTok', 'Instagram', 'YouTube']) {
        for (const box of await boxes(platform)) expect(box).toHaveAttribute('aria-pressed', 'false')
      }
    })
    expect(await screen.findByText('0 of 2 today')).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: /Uncheck all/ })).toBeNull()
  })

  it('ticks each platform independently, and none of them disappear', async () => {
    const user = userEvent.setup()
    const { campaign } = await setUp()
    renderScreen()

    const [tiktok] = await boxes('TikTok')
    await user.click(tiktok)

    await waitFor(async () => {
      const videos = await adapter.listVideos({ campaignId: campaign.id })
      const posts = (await Promise.all(videos.map((v) => adapter.listVideoPosts(v.id)))).flat()
      expect(posts.map((p) => p.platform)).toEqual(['TikTok'])
    })

    // The other two are still there, still unticked.
    await waitFor(async () => {
      expect((await boxes('TikTok'))[0]).toHaveAttribute('aria-pressed', 'true')
    })
    expect((await boxes('Instagram'))[0]).toHaveAttribute('aria-pressed', 'false')
    expect((await boxes('YouTube'))[0]).toHaveAttribute('aria-pressed', 'false')
  })

  it('counts one deliverable however many platforms it went to', async () => {
    const user = userEvent.setup()
    const { campaign } = await setUp()
    renderScreen()

    for (const platform of ['TikTok', 'Instagram', 'YouTube']) {
      await user.click((await boxes(platform))[0])
      await waitFor(async () => {
        expect((await boxes(platform))[0]).toHaveAttribute('aria-pressed', 'true')
      })
    }

    // One video, posted three times. Not three videos, and not three payments.
    const posted = (await adapter.listVideos({ campaignId: campaign.id })).filter(
      (v) => v.phase === 'posted',
    )
    expect(posted).toHaveLength(1)
    expect(posted[0].rate_snapshot_cents).toBe(3500)
    expect(await adapter.listVideoPosts(posted[0].id)).toHaveLength(3)
    expect(screen.getByText('1 of 1 today')).toBeInTheDocument()
  })

  it('marks a post without anything having been filmed in the app', async () => {
    // He filmed it on his phone, edited it elsewhere and posted it. The app
    // was never told, and has no business refusing to record it.
    const user = userEvent.setup()
    const { campaign } = await setUp()
    expect(await adapter.listVideos({ campaignId: campaign.id })).toHaveLength(0)

    renderScreen()
    await user.click((await boxes('Instagram'))[0])

    await waitFor(async () => {
      const posted = (await adapter.listVideos({ campaignId: campaign.id })).filter(
        (v) => v.phase === 'posted',
      )
      expect(posted).toHaveLength(1)
    })
    expect(screen.queryByText(/nothing ready to post/i)).toBeNull()
  })

  it('lets him mark all four when four are owed and one was filmed', async () => {
    const user = userEvent.setup()
    const { campaign } = await setUp(4, ['Instagram'])
    const filmed = await adapter.createVideo({
      campaign_id: campaign.id,
      setup: 'face',
      angle_id: null,
      script: null,
      blocked_reason: null,
      owed_for_date: null,
      rate_snapshot_cents: null,
      posted_at: null,
    })
    await adapter.advanceVideoPhase(filmed.id, { session: 'film' })

    renderScreen()
    expect(await boxes('Instagram')).toHaveLength(4)

    for (let i = 0; i < 4; i++) {
      const all = await boxes('Instagram')
      await user.click(all[i])
      await waitFor(async () => {
        expect((await boxes('Instagram'))[i]).toHaveAttribute('aria-pressed', 'true')
      })
    }

    await waitFor(() => {
      expect(screen.getByText('4 of 4 today')).toBeInTheDocument()
    })
    const posted = (await adapter.listVideos({ campaignId: campaign.id })).filter(
      (v) => v.phase === 'posted',
    )
    expect(posted).toHaveLength(4)
  })

  it('takes a post back, and the deliverable with it once nothing is left', async () => {
    const user = userEvent.setup()
    const { campaign } = await setUp(1, ['Instagram'])
    renderScreen()

    await user.click((await boxes('Instagram'))[0])
    await waitFor(async () => {
      const posted = (await adapter.listVideos({ campaignId: campaign.id })).filter(
        (v) => v.phase === 'posted',
      )
      expect(posted).toHaveLength(1)
    })

    await user.click((await boxes('Instagram'))[0])
    await waitFor(async () => {
      const posted = (await adapter.listVideos({ campaignId: campaign.id })).filter(
        (v) => v.phase === 'posted',
      )
      // Un-earned along with it: the rate goes when the last post does.
      expect(posted).toHaveLength(0)
    })
  })

  it('keeps a deliverable posted while it is still up somewhere else', async () => {
    const user = userEvent.setup()
    const { campaign } = await setUp(1, ['Instagram', 'TikTok'])
    renderScreen()

    await user.click((await boxes('Instagram'))[0])
    await waitFor(async () => {
      expect((await boxes('Instagram'))[0]).toHaveAttribute('aria-pressed', 'true')
    })
    await user.click((await boxes('TikTok'))[0])
    await waitFor(async () => {
      expect((await boxes('TikTok'))[0]).toHaveAttribute('aria-pressed', 'true')
    })

    await user.click((await boxes('TikTok'))[0])

    await waitFor(async () => {
      const posted = (await adapter.listVideos({ campaignId: campaign.id })).filter(
        (v) => v.phase === 'posted',
      )
      // Still out on Instagram, so still posted.
      expect(posted).toHaveLength(1)
    })
  })

  it('allows an extra post beyond what is owed', async () => {
    const user = userEvent.setup()
    await setUp(1, ['Instagram'])
    renderScreen()

    // The day's one post first, so the next tap really is an extra one.
    await user.click((await boxes('Instagram'))[0])
    await waitFor(async () => {
      expect((await boxes('Instagram'))[0]).toHaveAttribute('aria-pressed', 'true')
    })

    await user.click(screen.getByRole('button', { name: 'Instagram extra post' }))

    await waitFor(async () => {
      expect(await boxes('Instagram')).toHaveLength(2)
    })
    // Over-delivery reads as over-delivery, not as a broken denominator.
    expect(screen.getByText('2 of 1 today')).toBeInTheDocument()
  })

  it('shows every account whatever its warm-up status, with nothing about warming up', async () => {
    // "All accounts have to be shown in the post section, even if they're new
    // or they're warm, whatever." Accounts are ready from the start: no
    // badge, no note, and every box can be ticked.
    const user = userEvent.setup()
    const { accounts } = await setUp(1, ['Instagram', 'TikTok', 'YouTube'])
    await adapter.updateCampaignAccount(accounts[0].id, { status: 'warming' })
    await adapter.updateCampaignAccount(accounts[1].id, { status: 'new' })
    renderScreen()

    for (const platform of ['Instagram', 'TikTok', 'YouTube']) {
      expect(await screen.findByText(platform)).toBeInTheDocument()
      expect((await boxes(platform))[0]).toHaveAttribute('aria-pressed', 'false')
    }
    expect(screen.queryByText(/warm/i)).toBeNull()
    expect(screen.queryByText(/\bnew\b/i)).toBeNull()
    expect(screen.queryByText(/not ready/i)).toBeNull()

    await user.click((await boxes('Instagram'))[0])
    await waitFor(async () => {
      expect((await boxes('Instagram'))[0]).toHaveAttribute('aria-pressed', 'true')
    })
    expect(await screen.findByRole('status', { name: '1 of 1 posts done today' })).toBeInTheDocument()
  })

  it('keeps a campaign whose only account is still warming up, ready to tick', async () => {
    // It used to drop off the screen until the account was marked ready.
    const { accounts } = await setUp(1, ['Instagram'])
    await adapter.updateCampaignAccount(accounts[0].id, { status: 'warming' })
    renderScreen()

    expect(await screen.findByRole('heading', { name: 'Inflow' })).toBeInTheDocument()
    expect((await boxes('Instagram'))[0]).toHaveAttribute('aria-pressed', 'false')
    expect(screen.getByRole('status', { name: '0 of 1 posts done today' })).toBeInTheDocument()
    expect(screen.queryByText(/No platforms saved/)).toBeNull()
  })

  it('still says so when a campaign has no platforms at all', async () => {
    // Different situation, and the only way he learns to add one.
    await adapter.createCampaign({
      name: 'Platformless',
      company: null,
      default_setup: 'face',
      approval_mode: 'none',
      daily_post_quota: 1,
      pay_per_video_cents: 3500,
      cycle_size: null,
    })
    renderScreen()

    expect(await screen.findByText('Platformless')).toBeInTheDocument()
    expect(screen.getByText(/No platforms saved/)).toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'Add one on the campaign' })).toHaveAttribute(
      'href',
      expect.stringMatching(/^\/campaigns\/.+/),
    )
  })

  it('clears the next day, and yesterday does not fill today in', async () => {
    const { campaign, accounts } = await setUp(1, ['Instagram'])
    const video = await adapter.createVideo({
      campaign_id: campaign.id,
      setup: 'face',
      angle_id: null,
      script: null,
      blocked_reason: null,
      owed_for_date: null,
      rate_snapshot_cents: null,
      posted_at: null,
    })
    await adapter.addVideoPost({
      video_id: video.id,
      account_id: accounts[0].id,
      platform: 'Instagram',
      url: null,
      view_count: null,
      view_count_entered_at: null,
      posted_at: '2020-01-01T00:00:00.000Z',
    })

    renderScreen()

    expect((await boxes('Instagram'))[0]).toHaveAttribute('aria-pressed', 'false')
    expect(screen.getByText('0 of 1 today')).toBeInTheDocument()
  })
})

describe('the headline: posts done today', () => {
  it('counts deliverables across every campaign, once however many platforms each went to', async () => {
    const user = userEvent.setup()
    await setUp(2, ['TikTok', 'Instagram', 'YouTube'])
    const cheap = await adapter.createCampaign({
      name: 'Cheap',
      company: null,
      default_setup: 'face',
      daily_post_quota: 1,
      pay_per_video_cents: 1000,
      cycle_size: null,
    })
    await adapter.addCampaignAccount({ campaign_id: cheap.id, platform: 'TikTok', handle: '@cheap', status: 'ready' })
    renderScreen()

    expect(await screen.findByRole('status', { name: '0 of 3 posts done today' })).toBeInTheDocument()

    // Inflow's first deliverable on TikTok, then the same one on Instagram:
    // one post done, not two.
    const inflow = await screen.findByRole('group', { name: 'Inflow' })
    const inflowBoxes = async (platform: string) =>
      within((await within(inflow).findByText(platform)).closest('li')!)
        .getAllByRole('button')
        .filter((button) => button.getAttribute('aria-label')?.includes('post '))
    await user.click((await inflowBoxes('TikTok'))[0])
    expect(await screen.findByRole('status', { name: '1 of 3 posts done today' })).toBeInTheDocument()
    await user.click((await inflowBoxes('Instagram'))[0])
    await waitFor(async () => {
      expect((await inflowBoxes('Instagram'))[0]).toHaveAttribute('aria-pressed', 'true')
    })
    expect(screen.getByRole('status', { name: '1 of 3 posts done today' })).toBeInTheDocument()
    expect(screen.getByText('1 of 2 today')).toBeInTheDocument()
  })

  it('leaves out a campaign with no account to post from', async () => {
    // Nothing he can tick fills it, so counted in it would keep the day from
    // ever reading done.
    await setUp(1, ['Instagram'])
    await adapter.createCampaign({
      name: 'Platformless',
      company: null,
      default_setup: 'face',
      daily_post_quota: 2,
      pay_per_video_cents: 1000,
      cycle_size: null,
    })
    renderScreen()

    expect(await screen.findByText('Platformless')).toBeInTheDocument()
    expect(screen.getByRole('status', { name: '0 of 1 posts done today' })).toBeInTheDocument()
  })

  it('puts Made today under it, paying the rate once for three platforms', async () => {
    const user = userEvent.setup()
    await setUp()
    renderScreen()

    expect(await screen.findByLabelText('Made today')).toHaveTextContent('$0.00')
    for (const platform of ['TikTok', 'Instagram', 'YouTube']) {
      await user.click((await boxes(platform))[0])
      await waitFor(async () => {
        expect((await boxes(platform))[0]).toHaveAttribute('aria-pressed', 'true')
      })
    }

    // $35 a post, posted to three platforms: $35, never $105.
    await waitFor(() => expect(screen.getByLabelText('Made today')).toHaveTextContent('$35.00'))
    expect(screen.getByText('$35.00 a post · $35.00 made')).toBeInTheDocument()
    expect(screen.getByRole('status', { name: '1 of 1 posts done today' })).toBeInTheDocument()
  })
})

describe('the campaign card', () => {
  it('shows the rate on each platform where each platform pays separately', async () => {
    const { campaign, accounts } = await setUp(1, ['TikTok', 'Instagram'])
    await adapter.updateCampaign(campaign.id, { pays_per_platform: true })
    await adapter.updateCampaignAccount(accounts[1].id, { pay_per_post_cents: 1600 })
    renderScreen()

    expect(await screen.findByText('paid per platform')).toBeInTheDocument()
    expect(screen.getByText('@michael.financier · $35.00 a post')).toBeInTheDocument()
    expect(screen.getByText('@michael.financier · $16.00 a post')).toBeInTheDocument()
  })

  it('marks a bonus-only account as not owed, and Check all leaves it alone', async () => {
    const user = userEvent.setup()
    const { accounts } = await setUp(1, ['TikTok', 'Instagram', 'YouTube'])
    await adapter.updateCampaignAccount(accounts[2].id, { bonus_only: true })
    renderScreen()

    expect(await screen.findByText('@michael.financier · bonus only, not owed')).toBeInTheDocument()
    await user.click(await screen.findByRole('button', { name: 'Check all 2' }))
    await waitFor(async () => {
      expect((await boxes('Instagram'))[0]).toHaveAttribute('aria-pressed', 'true')
    })
    expect((await boxes('TikTok'))[0]).toHaveAttribute('aria-pressed', 'true')
    expect((await boxes('YouTube'))[0]).toHaveAttribute('aria-pressed', 'false')
  })
})

describe('with no campaigns', () => {
  it('says so and links to adding one', async () => {
    renderScreen()

    expect(await screen.findByText('No campaigns yet.')).toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'Add a campaign' })).toHaveAttribute('href', '/campaigns/new')
    expect(screen.queryByText(/BRIEFS/)).toBeNull()
  })
})

describe('order on the Post screen', () => {
  it('lists the campaign that pays best first', async () => {
    for (const [name, cents] of [
      ['Cheap', 1000],
      ['Rich', 9000],
      ['Middle', 4000],
    ] as const) {
      const campaign = await adapter.createCampaign({
        name,
        company: null,
        default_setup: 'face',
        approval_mode: 'none',
        daily_post_quota: 1,
        pay_per_video_cents: cents,
        cycle_size: null,
      })
      const account = await adapter.addCampaignAccount({
        campaign_id: campaign.id,
        platform: 'Instagram',
        handle: `@${name.toLowerCase()}`,
      })
      await adapter.updateCampaignAccount(account.id, { status: 'ready' })
    }

    renderScreen()
    await screen.findByRole('heading', { name: 'Rich' })

    const names = screen.getAllByRole('heading', { level: 2 }).map((h) => h.textContent)
    expect(names).toEqual(['Rich', 'Middle', 'Cheap'])
  })
})

describe('the neural view', () => {
  it('starts in the list view, with a button to switch', async () => {
    await setUp(1, ['Instagram'])
    renderScreen()

    await screen.findByRole('heading', { name: "Today's posts" })
    expect(screen.queryByLabelText('Open the brief for Inflow')).toBeNull()
  })

  it('switches to the network on a tap, and shows a link and a node for the campaign', async () => {
    const { campaign } = await setUp(1, ['Instagram'])
    const user = userEvent.setup()
    renderScreen()
    await screen.findByRole('heading', { name: "Today's posts" })

    await user.click(screen.getByRole('button', { name: 'Switch to the neural view' }))

    await screen.findByRole('button', { name: 'Switch to the list view' })
    expect(screen.getByRole('link', { name: 'Open the brief for Inflow' })).toHaveAttribute(
      'href',
      `/campaigns/${campaign.id}`,
    )
    expect(screen.getByRole('button', { name: 'Post for Inflow' })).toBeInTheDocument()
    // A one-post day says everything through the dot's own colour; the
    // count would only repeat it.
    expect(screen.queryByText('0/1')).toBeNull()
  })

  it('shows the count only where a day owes more than one post', async () => {
    // On a one-post day the dot's own colour already says done or not; the
    // count would only repeat it. On a three-post day it is the only thing
    // that says how far in he is.
    await setUp(3, ['Instagram'])
    const user = userEvent.setup()
    renderScreen()
    await screen.findByRole('heading', { name: "Today's posts" })

    await user.click(screen.getByRole('button', { name: 'Switch to the neural view' }))

    expect(await screen.findByText('0/3')).toBeInTheDocument()
  })

  it('remembers the chosen view across a remount', async () => {
    await setUp(1, ['Instagram'])
    const user = userEvent.setup()
    const first = renderScreen()
    await screen.findByRole('heading', { name: "Today's posts" })
    await user.click(screen.getByRole('button', { name: 'Switch to the neural view' }))
    await screen.findByRole('button', { name: 'Switch to the list view' })
    first.unmount()

    renderScreen()
    await screen.findByRole('button', { name: 'Switch to the list view' })
  })

  it('posts from the link exactly like a tap in the list view would', async () => {
    const { campaign } = await setUp(1, ['Instagram'])
    const user = userEvent.setup()
    renderScreen()
    await screen.findByRole('heading', { name: "Today's posts" })
    await user.click(screen.getByRole('button', { name: 'Switch to the neural view' }))
    await screen.findByRole('button', { name: 'Switch to the list view' })

    await user.click(screen.getByRole('button', { name: 'Post for Inflow' }))

    await waitFor(async () => {
      const posted = (await adapter.listVideos({ campaignId: campaign.id })).filter(
        (v) => v.phase === 'posted',
      )
      expect(posted).toHaveLength(1)
    })
    expect(
      await screen.findByRole('button', { name: 'Inflow is posted today - tap for one more' }),
    ).toBeInTheDocument()
    // The rate is locked in the same way markPosted always does - proven by
    // the posted video above, which only exists with a rate snapshot once
    // the campaign has one (see src/data/posting.ts markPosted).
    const [video] = await adapter.listVideos({ campaignId: campaign.id })
    expect(video.rate_snapshot_cents).toBe(3500)
  })

  it('shows several campaigns, best-paying first, each with its own link', async () => {
    for (const [name, cents] of [
      ['Cheap', 1000],
      ['Rich', 9000],
    ] as const) {
      const campaign = await adapter.createCampaign({
        name,
        company: null,
        default_setup: 'face',
        approval_mode: 'none',
        daily_post_quota: 1,
        pay_per_video_cents: cents,
        cycle_size: null,
      })
      const account = await adapter.addCampaignAccount({
        campaign_id: campaign.id,
        platform: 'Instagram',
        handle: `@${name.toLowerCase()}`,
      })
      await adapter.updateCampaignAccount(account.id, { status: 'ready' })
    }
    const user = userEvent.setup()
    renderScreen()
    await screen.findByRole('heading', { name: 'Rich' })
    await user.click(screen.getByRole('button', { name: 'Switch to the neural view' }))

    await screen.findByRole('button', { name: 'Switch to the list view' })
    const names = screen
      .getAllByRole('link')
      .map((link) => link.getAttribute('aria-label'))
      .filter((label) => label?.startsWith('Open the brief'))
    expect(names).toEqual([
      'Open the brief for Rich',
      'Open the brief for Cheap',
    ])
  })

  it('draws the node for a campaign with no accounts at all, but no post control', async () => {
    // Still owed - "still owe a campaign with no accounts at all, because
    // that is fixable" - so it belongs on the diagram, just with nothing to
    // tap yet.
    await adapter.createCampaign({
      name: 'Brand new',
      company: null,
      default_setup: 'face',
      approval_mode: 'none',
      daily_post_quota: 1,
      pay_per_video_cents: 1000,
      cycle_size: null,
    })
    const user = userEvent.setup()
    renderScreen()
    await screen.findByRole('heading', { name: "Today's posts" })
    await user.click(screen.getByRole('button', { name: 'Switch to the neural view' }))

    expect(await screen.findByRole('link', { name: 'Open the brief for Brand new' })).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: /Post for Brand new/ })).toBeNull()
  })
})
