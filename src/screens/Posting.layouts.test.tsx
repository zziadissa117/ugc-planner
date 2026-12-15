// The three layouts of the Post screen he is choosing between
// (/post?layout=a, b and c). They may only differ in where things sit: every
// box, every button, every count and every write is the same in all three.

import 'fake-indexeddb/auto'
import { cleanup, render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { IDBFactory } from 'fake-indexeddb'
import { MemoryRouter } from 'react-router-dom'
import { beforeEach, describe, expect, it, vi } from 'vitest'

import { DataContext } from '../data/context'
import { LocalAdapter } from '../data/local/LocalAdapter'
import { LocalDatabase } from '../data/local/db'
import type { Campaign } from '../data'
import { playCashRegister } from '../sound'
import { Posting } from './Posting'

vi.mock('../sound', async (original) => ({ ...(await original<typeof import('../sound')>()), playCashRegister: vi.fn() }))

const USER = '11111111-1111-4111-8111-111111111111'
let adapter: LocalAdapter
let campaign: Campaign

beforeEach(async () => {
  vi.mocked(playCashRegister).mockClear()
  indexedDB = new IDBFactory()
  const db = new LocalDatabase(`posting-layouts-${crypto.randomUUID()}`)
  adapter = new LocalAdapter(db, USER)
  await db.open()
  campaign = await adapter.createCampaign({
    name: 'Inflow',
    company: null,
    default_setup: 'face',
    daily_post_quota: 2,
    pay_per_video_cents: 3500,
    cycle_size: null,
  })
  for (const platform of ['TikTok', 'Instagram']) {
    await adapter.addCampaignAccount({ campaign_id: campaign.id, platform, handle: '@michael.financier' })
  }
})

function renderAt(search: string) {
  return render(
    <DataContext.Provider value={adapter}>
      <MemoryRouter initialEntries={[`/post${search}`]}>
        <Posting load={async () => null} />
      </MemoryRouter>
    </DataContext.Provider>,
  )
}

const board = async () => within(await screen.findByRole('group', { name: 'Inflow' }))
/** Every box on the campaign, + included, in the order it is drawn. */
const squares = async () => (await board()).getAllByRole('button', { name: /^(TikTok|Instagram) (post|extra)/ })
const pressed = async () => (await squares()).map((box) => box.getAttribute('aria-pressed') === 'true')

describe.each(['a', 'b', 'c'])('layout %s', (layout) => {
  it('has a box for every account and deliverable, and one more for each account', async () => {
    renderAt(`?layout=${layout}`)
    const names = (await squares()).map((box) => box.getAttribute('aria-label')).sort()
    expect(names).toEqual([
      'Instagram extra post',
      'Instagram post 1 of 2',
      'Instagram post 2 of 2',
      'TikTok extra post',
      'TikTok post 1 of 2',
      'TikTok post 2 of 2',
    ])
    expect(screen.getByRole('status')).toHaveAccessibleName('0 of 2 posts done today')
    expect(screen.getByLabelText('Made today')).toHaveTextContent('$0.00')
    expect(screen.getByText('Tick each platform as it goes up. Clears tomorrow.')).toBeInTheDocument()
    expect(screen.getByText('$35.00 a post')).toBeInTheDocument()
  })

  it('ticks in one tap, with the till, and no box moves', async () => {
    const user = userEvent.setup()
    renderAt(`?layout=${layout}`)
    const before = (await squares()).map((box) => box.getAttribute('aria-label'))
    const at = before.indexOf('Instagram post 1 of 2')

    await user.click((await squares())[at])

    await waitFor(async () => expect((await pressed())[at]).toBe(true))
    expect((await pressed()).filter(Boolean)).toHaveLength(1)
    expect((await squares()).map((box) => box.getAttribute('aria-label'))).toEqual(before)
    expect(playCashRegister).toHaveBeenCalledTimes(1)
    await waitFor(() => expect(screen.getByRole('status')).toHaveAccessibleName('1 of 2 posts done today'))
    expect(await screen.findByText('1 of 2 today')).toBeInTheDocument()

    // And takes it back.
    await user.click((await squares())[at])
    await waitFor(async () => expect(await pressed()).not.toContain(true))
  })

  it('turns the + he taps green where it stands, once the owed ones are done', async () => {
    const user = userEvent.setup()
    renderAt(`?layout=${layout}`)
    await user.click(await screen.findByRole('button', { name: 'Check all 4' }))
    await screen.findByRole('button', { name: 'Uncheck all 4' })
    const names = (await squares()).map((box) => box.getAttribute('aria-label'))
    const at = names.indexOf('Instagram extra post')

    await user.click((await squares())[at])

    // The same place now holds the tick, and a new + follows further along.
    await waitFor(async () => expect((await squares())[at]).toHaveAccessibleName('Instagram post 3 of 3'))
    expect((await squares())[at]).toHaveAttribute('aria-pressed', 'true')
    expect((await board()).getByRole('button', { name: 'Instagram extra post' })).toBeInTheDocument()
  })

  it('checks all, and asks before unchecking all', async () => {
    const user = userEvent.setup()
    renderAt(`?layout=${layout}`)
    await user.click(await screen.findByRole('button', { name: 'Check all 4' }))
    const uncheck = await screen.findByRole('button', { name: 'Uncheck all 4' })
    expect((await pressed()).filter(Boolean)).toHaveLength(4)
    expect(await screen.findByText('2 of 2 today')).toBeInTheDocument()

    await user.click(uncheck)
    expect((await pressed()).filter(Boolean)).toHaveLength(4)
    await user.click(screen.getByRole('button', { name: 'Tap again to uncheck 4' }))
    await waitFor(async () => expect(await pressed()).not.toContain(true))
  })

  it('says when an account is a bonus, and where to add platforms when there are none', async () => {
    const [account] = await adapter.listCampaignAccounts(campaign.id)
    await adapter.updateCampaignAccount(account.id, { bonus_only: true })
    await adapter.createCampaign({ name: 'Empty', company: null, default_setup: 'face', daily_post_quota: 1, pay_per_video_cents: null, cycle_size: null })
    renderAt(`?layout=${layout}`)
    expect((await (await board()).findAllByText(/bonus only/)).length).toBeGreaterThan(0)
    expect(within(screen.getByRole('group', { name: 'Empty' })).getByText(/No platforms saved/)).toBeInTheDocument()
  })
})

it('shows the stacked sections until he picks one', async () => {
  const look = async (search: string) => {
    renderAt(search)
    const found = (await screen.findByRole('group', { name: 'Inflow' })).className
    cleanup()
    return found
  }
  const a = await look('?layout=a')
  expect(await look('')).toBe(a)
  expect(await look('?layout=z')).toBe(a)
  expect(await look('?layout=b')).not.toBe(a)
  expect(await look('?layout=c')).not.toBe(a)
})
