// WARM-UP: he picks the accounts, and each gets its checklist. One tap ticks a
// step, the row stays where it is, and nothing here can hold an account off
// posting.

import 'fake-indexeddb/auto'
import { render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { IDBFactory } from 'fake-indexeddb'
import { MemoryRouter } from 'react-router-dom'
import { beforeEach, describe, expect, it, vi } from 'vitest'

import { WarmupCard } from '../components/WarmupCard'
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

/** An account on a campaign, not picked for anything. */
const addOnly = (platform: string, handle: string | null) => adapter.addCampaignAccount({ campaign_id: campaignId, platform, handle })
/** An account he picked to warm up. */
const add = async (platform: string, handle: string | null) => {
  const account = await addOnly(platform, handle)
  await adapter.markWarmupStep({ account_id: account.id, step: 'picked', done: true })
  return account
}
/** What was written, less the picking. */
const ticks = async () => (await adapter.listWarmupMarks()).filter((m) => m.step !== 'picked')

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

describe('with no account that could be warmed up', () => {
  it('says so and where to add one, and a YouTube account does not change that', async () => {
    await addOnly('YouTube', 'pump.daily')
    renderScreen()
    expect(await screen.findByRole('heading', { name: 'No accounts yet' })).toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'Campaigns' })).toHaveAttribute('href', '/campaigns')
    expect(screen.queryByRole('button', { name: 'Choose accounts' })).not.toBeInTheDocument()
  })
})

// "I want to choose the accounts I want to warm up. Make it a feature that I
// can choose again."
describe('choosing the accounts', () => {
  const pickBox = (name: string) => screen.getByRole('checkbox', { name })

  it('is the whole page at first: nothing is picked for him, and only his picks get a checklist', async () => {
    const user = userEvent.setup()
    await addOnly('Instagram', 'pump.daily')
    await addOnly('TikTok', 'pump.two')
    await addOnly('YouTube', 'pump.tube')
    renderScreen()
    expect(await screen.findByRole('heading', { name: 'Choose accounts' })).toBeInTheDocument()
    expect(screen.getAllByRole('checkbox').map((box) => box.getAttribute('aria-label'))).toEqual(['Instagram @pump.daily', 'TikTok @pump.two'])
    expect(screen.getAllByRole('checkbox').every((box) => box.getAttribute('aria-checked') === 'false')).toBe(true)
    expect(screen.getByRole('button', { name: 'Pick an account' })).toBeDisabled()

    await user.click(pickBox('TikTok @pump.two'))
    await user.click(screen.getByRole('button', { name: 'Warm up 1 account' }))
    expect(await screen.findByRole('heading', { name: '5 to do today' })).toBeInTheDocument()
    expect(screen.getByRole('group', { name: 'TikTok @pump.two' })).toBeInTheDocument()
    expect(screen.queryByRole('group', { name: 'Instagram @pump.daily' })).not.toBeInTheDocument()
  })

  it('can be done again, several at once, and keeps what was ticked', async () => {
    const user = userEvent.setup()
    await add('Instagram', 'pump.daily')
    await add('TikTok', 'pump.two')
    await addOnly('Facebook', 'pump.page')
    renderScreen()
    await screen.findByRole('heading', { name: '10 to do today' })
    await user.click(step('Instagram @pump.daily', 'Fill in the profile'))
    await screen.findByRole('heading', { name: '9 to do today' })

    await user.click(screen.getByRole('button', { name: 'Choose accounts' }))
    const sheet = within(screen.getByRole('dialog', { name: 'Choose accounts' }))
    expect(sheet.getByRole('checkbox', { name: 'Instagram @pump.daily' })).toBeChecked()
    expect(sheet.getByRole('checkbox', { name: 'Facebook @pump.page' })).not.toBeChecked()
    await user.click(sheet.getByRole('checkbox', { name: 'Instagram @pump.daily' }))
    await user.click(sheet.getByRole('checkbox', { name: 'TikTok @pump.two' }))
    await user.click(sheet.getByRole('checkbox', { name: 'Facebook @pump.page' }))
    await user.click(sheet.getByRole('button', { name: 'Save' }))

    expect(await screen.findByRole('group', { name: 'Facebook @pump.page' })).toBeInTheDocument()
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
    expect(screen.queryByRole('group', { name: 'TikTok @pump.two' })).not.toBeInTheDocument()

    await user.click(screen.getByRole('button', { name: 'Choose accounts' }))
    await user.click(screen.getByRole('checkbox', { name: 'Instagram @pump.daily' }))
    await user.click(screen.getByRole('button', { name: 'Save' }))
    await waitFor(() => expect(screen.getByRole('group', { name: 'Instagram @pump.daily' })).toBeInTheDocument())
    expect(card('Instagram @pump.daily').getByText('4 to do')).toBeInTheDocument()
  })

  it('changes nothing when the sheet is closed without saving', async () => {
    const user = userEvent.setup()
    await add('Instagram', 'pump.daily')
    renderScreen()
    await screen.findByRole('heading', { name: '5 to do today' })
    await user.click(screen.getByRole('button', { name: 'Choose accounts' }))
    await user.click(screen.getByRole('checkbox', { name: 'Instagram @pump.daily' }))
    await user.click(screen.getByRole('button', { name: 'Close' }))
    expect(screen.getByRole('heading', { name: '5 to do today' })).toBeInTheDocument()
    expect(await adapter.listWarmupMarks()).toHaveLength(1)
  })

  it('offers a finished account again, and goes back to choosing when all are dropped', async () => {
    const user = userEvent.setup()
    await add('Instagram', 'pump.daily')
    renderScreen()
    await screen.findByRole('heading', { name: '5 to do today' })
    await user.click(step('Instagram @pump.daily', 'Judge the account'))
    expect(await screen.findByRole('heading', { name: 'Choose accounts' })).toBeInTheDocument()
    expect(screen.getByText('Warm-up finished')).toBeInTheDocument()

    await user.click(pickBox('Instagram @pump.daily'))
    await user.click(screen.getByRole('button', { name: 'Warm up 1 account' }))
    expect(await screen.findByRole('heading', { name: '5 to do today' })).toBeInTheDocument()
  })
})

describe('a picked account', () => {
  it('opens on day 1 with its setup and first session waiting, the country step optional', async () => {
    await add('Instagram', '@pump.daily')
    renderScreen()
    expect(await screen.findByRole('heading', { name: '5 to do today' })).toBeInTheDocument()
    const ig = card('Instagram @pump.daily')
    expect(ig.getByText('Pumpfun · Day 1')).toBeInTheDocument()
    expect(ig.getAllByRole('checkbox').map((box) => box.getAttribute('aria-label'))).toEqual([
      'Fill in the profile',
      'Switch to a creator account',
      'Add it to Postiz ASAP',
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
    expect(ig.getAllByText('Today')).toHaveLength(5)
    expect(ig.getByText('Day 14')).toBeInTheDocument()
    // Every step is one line until its name is tapped.
    expect(ig.queryByText('Profile > Menu > Account Status')).not.toBeInTheDocument()
  })

  it('says what a step means, and where it is, on a tap on its name', async () => {
    const user = userEvent.setup()
    await add('Instagram', 'pump.daily')
    renderScreen()
    await screen.findByRole('heading', { name: '5 to do today' })
    await user.click(about('Instagram @pump.daily', 'Check Account Status is clean'))
    expect(screen.getByText('Profile > Menu > Account Status')).toBeInTheDocument()
    // Opening it ticks nothing.
    expect(step('Instagram @pump.daily', 'Check Account Status is clean')).not.toBeChecked()

    await user.click(about('Instagram @pump.daily', 'Add it to Postiz ASAP'))
    expect(screen.getByText('In Postiz, open Calendar and click Add Channel in the left sidebar.')).toBeInTheDocument()
    expect(screen.getByText('Pick Instagram and log in to this account.')).toBeInTheDocument()
    expect(step('Instagram @pump.daily', 'Add it to Postiz ASAP')).not.toBeChecked()

    await user.click(about('Instagram @pump.daily', 'Judge the account'))
    expect(screen.getByText('Count how many of its videos cleared 1,000 views. One video is not a verdict.')).toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'Open Ideate' })).toHaveAttribute('href', '/ideate')
  })

  it('ticks a step in one tap, keeps every row where it was, and un-ticks on a second tap', async () => {
    const user = userEvent.setup()
    const account = await add('Instagram', 'pump.daily')
    renderScreen()
    await screen.findByRole('heading', { name: '5 to do today' })
    const order = () => card('Instagram @pump.daily').getAllByRole('checkbox').map((box) => box.getAttribute('aria-label'))
    const before = order()

    await user.click(step('Instagram @pump.daily', 'Scroll session 1'))
    expect(await screen.findByRole('heading', { name: '4 to do today' })).toBeInTheDocument()
    expect(step('Instagram @pump.daily', 'Scroll session 1')).toBeChecked()
    expect(order()).toEqual(before)
    expect((await ticks()).map((m) => [m.account_id, m.step, m.done])).toEqual([[account.id, 'session_1', true]])

    await user.click(step('Instagram @pump.daily', 'Scroll session 1'))
    expect(await screen.findByRole('heading', { name: '5 to do today' })).toBeInTheDocument()
    expect(step('Instagram @pump.daily', 'Scroll session 1')).not.toBeChecked()
    expect(await ticks()).toHaveLength(2)
  })

  it('stays open after its last waiting step is ticked', async () => {
    const user = userEvent.setup()
    await add('TikTok', 'pump.daily')
    renderScreen()
    await screen.findByRole('heading', { name: '5 to do today' })
    for (const label of ['Add it to Postiz ASAP', 'Fill in the profile', 'Run Account check', 'Check the account region', 'Scroll session 1']) {
      await user.click(step('TikTok @pump.daily', label))
    }
    expect(await screen.findByRole('heading', { name: 'Up to date' })).toBeInTheDocument()
    expect(step('TikTok @pump.daily', 'Scroll session 2')).toBeInTheDocument()
  })

  it('shows the countries on a tap, India first', async () => {
    const user = userEvent.setup()
    await add('Instagram', 'pump.daily')
    renderScreen()
    await screen.findByRole('heading', { name: '5 to do today' })
    expect(screen.queryByText(/India/)).not.toBeInTheDocument()
    await user.click(about('Instagram @pump.daily', 'Restrict countries'))
    expect(screen.getByText('India, Indonesia, Brazil, Turkey, Mexico, Philippines')).toBeInTheDocument()
  })

  it('starts the warm-up timer from a session step', async () => {
    const user = userEvent.setup()
    await add('Instagram', 'pump.daily')
    renderScreen()
    await screen.findByRole('heading', { name: '5 to do today' })
    await user.click(about('Instagram @pump.daily', 'Scroll session 1'))
    await user.click(card('Instagram @pump.daily').getByRole('button', { name: 'Start a 15 minute timer' }))
    await waitFor(() => expect(readTimers().find((t) => t.kind === 'warmup')?.minutes).toBe(15))
  })

  it('reads "not saved yet" for an account with no handle, and gives each account its own card', async () => {
    await add('Instagram', null)
    await add('TikTok', 'pump.daily')
    renderScreen()
    expect(await screen.findByRole('heading', { name: '10 to do today' })).toBeInTheDocument()
    expect(screen.getByRole('group', { name: 'Instagram not saved yet' })).toBeInTheDocument()
    expect(screen.getByText('2 accounts')).toBeInTheDocument()
    // Only the first one with something waiting is open; the next is a tap away.
    expect(card('Instagram not saved yet').getAllByRole('checkbox')).toHaveLength(11)
    expect(card('TikTok @pump.daily').queryAllByRole('checkbox')).toHaveLength(0)
    expect(card('TikTok @pump.daily').getByText('5 to do')).toBeInTheDocument()
  })
})

describe('the warm-up post', () => {
  it('asks if it did well once it is ticked: No adds another, Yes makes the account ready', async () => {
    const user = userEvent.setup()
    await add('Instagram', 'pump.daily')
    renderScreen()
    await screen.findByRole('heading', { name: '5 to do today' })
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
    expect((await ticks()).map((m) => m.step)).toEqual(['warm_post_1', 'warm_bad_1', 'warm_post_2', 'warm_good_2'])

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
    await screen.findByRole('heading', { name: '5 to do today' })
    await user.click(about('Instagram @pump.daily', 'Switch to a creator account'))
    const how = within(screen.getByRole('list', { name: 'How to: Switch to a creator account' }))
    expect(how.getByText('Tap Switch to professional account.')).toBeInTheDocument()
    expect(step('Instagram @pump.daily', 'Switch to a creator account')).not.toBeChecked()
  })
})

// "Make it a little bit more visible for the students to actually find it."
describe("TODAY's warm-up card", () => {
  const renderCard = async () => {
    render(
      <DataContext.Provider value={adapter}>
        <MemoryRouter>
          <WarmupCard today={localToday()} />
        </MemoryRouter>
      </DataContext.Provider>,
    )
    const link = await screen.findByRole('link', { name: /Warm-up/ })
    expect(link).toHaveAttribute('href', '/warmup')
    return within(link)
  }

  it('is there before there is any account', async () => {
    expect((await renderCard()).getByText('Get a new account ready')).toBeInTheDocument()
  })

  it('asks him to choose while nothing is picked', async () => {
    await addOnly('Instagram', 'pump.daily')
    const card = await renderCard()
    expect(card.getByText('Choose your accounts')).toBeInTheDocument()
    expect(card.queryByText(/to do today/)).not.toBeInTheDocument()
  })

  it('says how many steps are waiting', async () => {
    await add('Instagram', 'pump.daily')
    const card = await renderCard()
    expect(card.getByText('5 to do today')).toBeInTheDocument()
    expect(card.getByText('1 account')).toBeInTheDocument()
  })

  it('reads "Up to date" once today is done', async () => {
    const account = await add('TikTok', 'pump.daily')
    for (const key of ['postiz', 'profile', 'status', 'region', 'session_1'] as const) {
      await adapter.markWarmupStep({ account_id: account.id, step: key, done: true })
    }
    expect((await renderCard()).getByText('Up to date')).toBeInTheDocument()
  })
})
