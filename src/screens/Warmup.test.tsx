// WARM-UP: every new account's checklist. One tap ticks a step, the row stays
// where it is, and nothing here can hold an account off posting.

import 'fake-indexeddb/auto'
import { render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { IDBFactory } from 'fake-indexeddb'
import { MemoryRouter } from 'react-router-dom'
import { beforeEach, describe, expect, it, vi } from 'vitest'

import { WarmupLine } from '../components/WarmupLine'
import { DataContext } from '../data/context'
import { LocalDatabase } from '../data/local/db'
import { LocalAdapter, localToday } from '../data/local/LocalAdapter'
import { readTimers } from '../warmupTimer'
import { WarmupTimersProvider } from '../warmupTimers'
import { Warmup } from './Warmup'

vi.mock('../sound', () => ({ playWarmupDone: vi.fn(), unlockAudio: vi.fn() }))

const USER = '11111111-1111-4111-8111-111111111111'
let adapter: LocalAdapter
let campaignId: string

beforeEach(async () => {
  indexedDB = new IDBFactory()
  localStorage.clear()
  const db = new LocalDatabase(`warmup-screen-${crypto.randomUUID()}`)
  adapter = new LocalAdapter(db, USER)
  await db.open()
  campaignId = (
    await adapter.createCampaign({
      name: 'Pumpfun',
      company: null,
      default_setup: 'face',
      posts_per_week: 7,
      pay_per_video_cents: 1000,
      cycle_size: null,
      min_views: 1000,
    })
  ).id
})

const add = (platform: string, handle: string | null) => adapter.addCampaignAccount({ campaign_id: campaignId, platform, handle })

function renderScreen() {
  return render(
    <DataContext.Provider value={adapter}>
      <MemoryRouter>
        <WarmupTimersProvider>
          <Warmup />
        </WarmupTimersProvider>
      </MemoryRouter>
    </DataContext.Provider>,
  )
}

const card = (name: string) => within(screen.getByRole('group', { name }))
const step = (name: string, label: string) => card(name).getByRole('checkbox', { name: label })
/** The step's name: a tap on it opens what it means. */
const about = (name: string, label: string) => card(name).getByRole('button', { name: new RegExp(`^${label}`) })

describe('with nothing to warm up', () => {
  it('says so, and a YouTube account does not change that', async () => {
    await add('YouTube', 'pump.daily')
    renderScreen()
    expect(await screen.findByRole('heading', { name: 'No new accounts' })).toBeInTheDocument()
    expect(screen.queryByRole('list', { name: 'New accounts' })).not.toBeInTheDocument()
  })
})

describe('a new account', () => {
  it('opens on day 1 with its setup and first session waiting, the country step optional', async () => {
    await add('Instagram', '@pump.daily')
    renderScreen()
    expect(await screen.findByRole('heading', { name: '4 to do today' })).toBeInTheDocument()
    const ig = card('Instagram @pump.daily')
    expect(ig.getByText('Pumpfun · Day 1')).toBeInTheDocument()
    expect(ig.getAllByRole('checkbox').map((box) => box.getAttribute('aria-label'))).toEqual([
      'Fill in the profile',
      'Switch to a creator account',
      'Check Account Status is clean',
      'Restrict countries',
      'Scroll session 1',
      'Scroll session 2',
      'Warm-up post',
      'Post the first brand video',
      'Check the first videos are being shown',
      'Judge the account',
    ])
    expect(ig.getByText('Optional')).toBeInTheDocument()
    expect(ig.getAllByText('Today')).toHaveLength(4)
    expect(ig.getByText('Day 14')).toBeInTheDocument()
    // Every step is one line until its name is tapped.
    expect(ig.queryByText('Profile > Menu > Account Status')).not.toBeInTheDocument()
  })

  it('says what a step means, and where it is, on a tap on its name', async () => {
    const user = userEvent.setup()
    await add('Instagram', 'pump.daily')
    renderScreen()
    await screen.findByRole('heading', { name: '4 to do today' })
    await user.click(about('Instagram @pump.daily', 'Check Account Status is clean'))
    expect(screen.getByText('Profile > Menu > Account Status')).toBeInTheDocument()
    // Opening it ticks nothing.
    expect(step('Instagram @pump.daily', 'Check Account Status is clean')).not.toBeChecked()

    await user.click(about('Instagram @pump.daily', 'Judge the account'))
    expect(screen.getByText('Count how many of its videos cleared 1,000 views. One video is not a verdict.')).toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'Open Ideate' })).toHaveAttribute('href', '/ideate')
  })

  it('ticks a step in one tap, keeps every row where it was, and un-ticks on a second tap', async () => {
    const user = userEvent.setup()
    const account = await add('Instagram', 'pump.daily')
    renderScreen()
    await screen.findByRole('heading', { name: '4 to do today' })
    const order = () => card('Instagram @pump.daily').getAllByRole('checkbox').map((box) => box.getAttribute('aria-label'))
    const before = order()

    await user.click(step('Instagram @pump.daily', 'Scroll session 1'))
    expect(await screen.findByRole('heading', { name: '3 to do today' })).toBeInTheDocument()
    expect(step('Instagram @pump.daily', 'Scroll session 1')).toBeChecked()
    expect(order()).toEqual(before)
    expect((await adapter.listWarmupMarks()).map((m) => [m.account_id, m.step, m.done])).toEqual([[account.id, 'session_1', true]])

    await user.click(step('Instagram @pump.daily', 'Scroll session 1'))
    expect(await screen.findByRole('heading', { name: '4 to do today' })).toBeInTheDocument()
    expect(step('Instagram @pump.daily', 'Scroll session 1')).not.toBeChecked()
    expect(await adapter.listWarmupMarks()).toHaveLength(2)
  })

  it('stays open after its last waiting step is ticked', async () => {
    const user = userEvent.setup()
    await add('TikTok', 'pump.daily')
    renderScreen()
    await screen.findByRole('heading', { name: '4 to do today' })
    for (const label of ['Fill in the profile', 'Run Account check', 'Check the account region', 'Scroll session 1']) {
      await user.click(step('TikTok @pump.daily', label))
    }
    expect(await screen.findByRole('heading', { name: 'Up to date' })).toBeInTheDocument()
    expect(step('TikTok @pump.daily', 'Scroll session 2')).toBeInTheDocument()
  })

  it('shows the countries on a tap, India first', async () => {
    const user = userEvent.setup()
    await add('Instagram', 'pump.daily')
    renderScreen()
    await screen.findByRole('heading', { name: '4 to do today' })
    expect(screen.queryByText(/India/)).not.toBeInTheDocument()
    await user.click(about('Instagram @pump.daily', 'Restrict countries'))
    expect(screen.getByText('India, Indonesia, Brazil, Turkey, Mexico, Philippines')).toBeInTheDocument()
  })

  it('starts the warm-up timer from a session step', async () => {
    const user = userEvent.setup()
    await add('Instagram', 'pump.daily')
    renderScreen()
    await screen.findByRole('heading', { name: '4 to do today' })
    await user.click(about('Instagram @pump.daily', 'Scroll session 1'))
    await user.click(card('Instagram @pump.daily').getByRole('button', { name: 'Start a 15 minute timer' }))
    await waitFor(() => expect(readTimers().find((t) => t.kind === 'warmup')?.minutes).toBe(15))
  })

  it('reads "not saved yet" for an account with no handle, and gives each account its own card', async () => {
    await add('Instagram', null)
    await add('TikTok', 'pump.daily')
    renderScreen()
    expect(await screen.findByRole('heading', { name: '8 to do today' })).toBeInTheDocument()
    expect(screen.getByRole('group', { name: 'Instagram not saved yet' })).toBeInTheDocument()
    expect(screen.getByText('2 new accounts')).toBeInTheDocument()
    // Only the first one with something waiting is open; the next is a tap away.
    expect(card('Instagram not saved yet').getAllByRole('checkbox')).toHaveLength(10)
    expect(card('TikTok @pump.daily').queryAllByRole('checkbox')).toHaveLength(0)
    expect(card('TikTok @pump.daily').getByText('4 to do')).toBeInTheDocument()
  })
})

describe('the warm-up post', () => {
  it('asks if it did well once it is ticked: No adds another, Yes makes the account ready', async () => {
    const user = userEvent.setup()
    await add('Instagram', 'pump.daily')
    renderScreen()
    await screen.findByRole('heading', { name: '4 to do today' })
    const name = 'Instagram @pump.daily'
    expect(card(name).getByText('Did the warm-up post do well?')).toBeInTheDocument()
    expect(card(name).getAllByText('When ready')).toHaveLength(2)
    expect(card(name).queryByRole('button', { name: 'Yes, account ready' })).toBeNull()

    await user.click(step(name, 'Warm-up post'))
    await user.click(await card(name).findByRole('button', { name: 'No, do another' }))
    await user.click(await card(name).findByRole('checkbox', { name: 'Warm-up post 2' }))
    // Answered: undone by changing the answer, not by a stray tap on its circle.
    expect(step(name, 'Warm-up post')).toBeDisabled()

    await user.click(await card(name).findByRole('button', { name: 'Yes, account ready' }))
    expect(await card(name).findByText('Pumpfun · Day 1 · Ready')).toBeInTheDocument()
    expect((await adapter.listWarmupMarks()).map((m) => m.step)).toEqual(['warm_post_1', 'warm_bad_1', 'warm_post_2', 'warm_good_2'])

    await user.click(about(name, 'Did warm-up post 2 do well'))
    await user.click(card(name).getByRole('button', { name: 'Change answer' }))
    expect(await card(name).findByText('Pumpfun · Day 1')).toBeInTheDocument()
    expect(card(name).getByRole('button', { name: 'Yes, account ready' })).toBeInTheDocument()
  })
})

describe('how to do a step', () => {
  it('walks through switching to a creator account, and ticks nothing', async () => {
    const user = userEvent.setup()
    await add('Instagram', 'pump.daily')
    renderScreen()
    await screen.findByRole('heading', { name: '4 to do today' })
    await user.click(about('Instagram @pump.daily', 'Switch to a creator account'))
    const how = within(screen.getByRole('list', { name: 'How to: Switch to a creator account' }))
    expect(how.getByText('Tap Switch to professional account.')).toBeInTheDocument()
    expect(step('Instagram @pump.daily', 'Switch to a creator account')).not.toBeChecked()
  })
})

describe('putting an account aside', () => {
  it('"Not a new account" takes it off the list, and "Bring back" returns it', async () => {
    const user = userEvent.setup()
    await add('Instagram', 'pump.daily')
    renderScreen()
    await screen.findByRole('heading', { name: '4 to do today' })
    await user.click(card('Instagram @pump.daily').getByRole('button', { name: 'Not a new account' }))
    expect(await screen.findByRole('heading', { name: 'No new accounts' })).toBeInTheDocument()

    await user.click(screen.getByText('Put aside'))
    await user.click(screen.getByRole('button', { name: 'Bring back Instagram @pump.daily' }))
    expect(await screen.findByRole('heading', { name: '4 to do today' })).toBeInTheDocument()
  })
})

describe("TODAY's warm-up line", () => {
  const renderLine = () =>
    render(
      <DataContext.Provider value={adapter}>
        <MemoryRouter>
          <WarmupLine today={localToday()} />
        </MemoryRouter>
      </DataContext.Provider>,
    )

  it('is not there with no new account', async () => {
    await add('YouTube', 'pump.daily')
    renderLine()
    await waitFor(async () => expect(await adapter.listCampaignAccounts()).toHaveLength(1))
    expect(screen.queryByRole('link')).not.toBeInTheDocument()
  })

  it('says how many steps are waiting and opens the checklist', async () => {
    await add('Instagram', 'pump.daily')
    renderLine()
    const line = await screen.findByRole('link', { name: /Warm-up/ })
    expect(line).toHaveAttribute('href', '/warmup')
    expect(within(line).getByText('4 to do today')).toBeInTheDocument()
  })

  it('reads "Up to date" once today is done', async () => {
    const account = await add('TikTok', 'pump.daily')
    for (const key of ['profile', 'status', 'region', 'session_1'] as const) {
      await adapter.markWarmupStep({ account_id: account.id, step: key, done: true })
    }
    renderLine()
    expect(await screen.findByText('Up to date')).toBeInTheDocument()
  })
})
