// Money on POST is optional: a switch in Setup takes every amount off the
// screen, and nothing about the posts - or what they earn - changes.

import 'fake-indexeddb/auto'
import { render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { IDBFactory } from 'fake-indexeddb'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { MemoryRouter } from 'react-router-dom'

import { DataContext } from '../data/context'
import { LocalAdapter } from '../data/local/LocalAdapter'
import { LocalDatabase } from '../data/local/db'
import { postMoneyShown, setPostMoneyShown } from '../postMoney'
import { Posting } from './Posting'

vi.mock('../sync/owner', () => ({ useIsOwner: () => true }))

const USER = '11111111-1111-4111-8111-111111111111'
let adapter: LocalAdapter

beforeEach(async () => {
  indexedDB = new IDBFactory()
  localStorage.clear()
  const db = new LocalDatabase(`post-money-${crypto.randomUUID()}`)
  adapter = new LocalAdapter(db, USER)
  await db.open()
})

async function campaigns() {
  const base = { company: null, default_setup: 'face', approval_mode: 'none', daily_post_quota: 1, cycle_size: null } as const
  const inflow = await adapter.createCampaign({ ...base, name: 'Inflow', pay_per_video_cents: 3500 })
  await adapter.addCampaignAccount({ campaign_id: inflow.id, platform: 'TikTok', handle: '@me', status: 'ready' })
  const vertus = await adapter.createCampaign({ ...base, name: 'Vertus', pay_per_video_cents: 2000 })
  await adapter.addCampaignAccount({ campaign_id: vertus.id, platform: 'Instagram', handle: '@me', status: 'ready', pay_per_post_cents: 1200 })
  await adapter.addCampaignAccount({ campaign_id: vertus.id, platform: 'TikTok', handle: '@me', status: 'ready', pay_per_post_cents: 800 })
}

const renderScreen = () =>
  render(
    <DataContext.Provider value={adapter}>
      <MemoryRouter>
        <Posting />
      </MemoryRouter>
    </DataContext.Provider>,
  )

describe('money on POST', () => {
  it('is shown until it is turned off', async () => {
    await campaigns()
    const { container } = renderScreen()
    await screen.findByText('Inflow')
    expect(screen.getByLabelText('Made today')).toBeInTheDocument()
    expect(container.textContent).toContain('$35.00 a post')
    expect(container.textContent).toContain('$12.00 a post')
    expect(screen.getByRole('button', { name: /Add detailing or media maxing/ })).toBeInTheDocument()
  })

  it('off, leaves no amount anywhere and keeps the posts and the sound button', async () => {
    await campaigns()
    await adapter.addSideIncome({
      source: 'detailing',
      amount_cents: 18000,
      currency: 'CAD',
      earned_on: new Date().toLocaleDateString('en-CA'),
    })
    setPostMoneyShown(false)
    const user = userEvent.setup()
    const { container } = renderScreen()
    await screen.findByText('Inflow')
    const noMoney = () => {
      expect(container.textContent).not.toMatch(/\$|CAD|USD|made|paid per platform/i)
      expect(screen.queryByLabelText('Made today')).toBeNull()
      expect(screen.queryByRole('button', { name: /Add detailing or media maxing/ })).toBeNull()
    }
    noMoney()
    expect(screen.getAllByRole('button', { name: 'Turn the sound off' })).toHaveLength(1)

    await user.click(screen.getAllByRole('button', { name: 'TikTok post 1 of 1' })[0])
    await waitFor(() => expect(screen.getByRole('status')).toHaveAccessibleName('1 of 2 posts done today'))
    noMoney()
  })

  it('still earns while it is off, so turning it back on shows the true day', async () => {
    await campaigns()
    setPostMoneyShown(false)
    const user = userEvent.setup()
    const hidden = renderScreen()
    await user.click((await screen.findAllByRole('button', { name: 'TikTok post 1 of 1' }))[0])
    await waitFor(async () => expect(await adapter.listEarningsEvents()).toHaveLength(1))
    hidden.unmount()

    setPostMoneyShown(true)
    renderScreen()
    const [event] = await adapter.listEarningsEvents()
    expect(event.amount_cents).toBeGreaterThan(0)
    await waitFor(() =>
      expect(screen.getByLabelText('Made today')).toHaveTextContent(`$${(event.amount_cents / 100).toFixed(2)}`),
    )
  })

  it('off with no campaigns, has no empty score section', async () => {
    setPostMoneyShown(false)
    renderScreen()
    await screen.findByText('No campaigns yet.')
    expect(screen.queryByLabelText('Made today')).toBeNull()
    expect(screen.queryByRole('button', { name: /sound/ })).toBeNull()
  })

  it('is remembered on the device', () => {
    expect(postMoneyShown()).toBe(true)
    setPostMoneyShown(false)
    expect(postMoneyShown()).toBe(false)
    setPostMoneyShown(true)
    expect(postMoneyShown()).toBe(true)
  })
})
