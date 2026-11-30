// THE BATCH page: set the rules, then +1 (or a whole amount) filmed, then
// edited, with one Undo. It never touches a video, a POST box or the money.

import 'fake-indexeddb/auto'
import { render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { IDBFactory } from 'fake-indexeddb'
import { MemoryRouter } from 'react-router-dom'
import { beforeEach, describe, expect, it, vi } from 'vitest'

import { BatchLine } from '../components/BatchLine'
import { DataContext } from '../data/context'
import { LocalDatabase } from '../data/local/db'
import { LocalAdapter, localToday } from '../data/local/LocalAdapter'
import { Batch } from './Batch'

let owner = true
vi.mock('../sync/owner', () => ({ useIsOwner: () => owner }))

const USER = '11111111-1111-4111-8111-111111111111'
let adapter: LocalAdapter

beforeEach(async () => {
  indexedDB = new IDBFactory()
  owner = true
  const db = new LocalDatabase(`batch-screen-${crypto.randomUUID()}`)
  adapter = new LocalAdapter(db, USER)
  await db.open()
  for (const [name, weekly, min] of [
    ['Pumpfun', 28, 1000],
    ['Nansen', 175, 1000],
    ['Vaza', 14, null],
  ] as const) {
    await adapter.createCampaign({
      name,
      company: null,
      default_setup: 'face',
      posts_per_week: weekly,
      pay_per_video_cents: 1000,
      cycle_size: null,
      min_views: min,
    })
  }
})

function renderBatch() {
  return render(
    <DataContext.Provider value={adapter}>
      <MemoryRouter>
        <Batch />
      </MemoryRouter>
    </DataContext.Provider>,
  )
}

const box = (name: string) => screen.getByRole('textbox', { name: `${name} videos` })

describe('setting the rules', () => {
  it("starts each campaign at what it owes for a week, Nansen left out, and adds them up", async () => {
    renderBatch()
    expect(await screen.findByRole('heading', { name: 'Plan the batch' })).toBeInTheDocument()
    expect(box('Pumpfun')).toHaveValue('28')
    expect(box('Vaza')).toHaveValue('14')
    expect(box('Nansen')).toHaveValue('0')
    expect(screen.getByText("Made in the cutter's Batch tab")).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Start · 42 videos' })).toBeEnabled()
  })

  it('asks a student for Nansen like any other campaign', async () => {
    owner = false
    renderBatch()
    expect(await screen.findByRole('textbox', { name: 'Nansen videos' })).toHaveValue('175')
  })

  it('takes a typed number and a shorter batch', async () => {
    const user = userEvent.setup()
    renderBatch()
    await screen.findByRole('heading', { name: 'Plan the batch' })
    await user.clear(box('Vaza'))
    await user.type(box('Vaza'), '0')
    expect(screen.getByRole('button', { name: 'Start · 28 videos' })).toBeInTheDocument()

    // Done by the third day: three sevenths of the week, the rounding
    // carried so a week of batches adds up to the week.
    const third = within(screen.getByRole('radiogroup', { name: 'Done by' })).getAllByRole('radio')[2]
    await user.click(third)
    expect(box('Pumpfun')).toHaveValue('12')
    expect(screen.getByText(/3 days/)).toBeInTheDocument()
  })
})

describe('a batch in progress', () => {
  async function start(user: ReturnType<typeof userEvent.setup>) {
    renderBatch()
    await screen.findByRole('heading', { name: 'Plan the batch' })
    await user.click(screen.getByRole('button', { name: 'Start · 42 videos' }))
    return screen.findByRole('heading', { name: '0 of 42 edited' })
  }

  it('counts +1 filmed then +1 edited, and Undo takes back the latest press', async () => {
    const user = userEvent.setup()
    await start(user)
    // Nansen at 0 is not a row.
    expect(within(screen.getByRole('list', { name: 'Campaigns in this batch' })).queryByText('Nansen')).toBeNull()

    // Nothing filmed yet, so nothing to edit.
    expect(screen.getByRole('button', { name: 'Pumpfun: +1 edited' })).toBeDisabled()
    await user.click(screen.getByRole('button', { name: 'Pumpfun: +1 filmed' }))
    await waitFor(() => expect(screen.getByRole('button', { name: 'Pumpfun: +1 edited' })).toBeEnabled())
    await user.click(screen.getByRole('button', { name: 'Pumpfun: +1 edited' }))
    expect(await screen.findByRole('heading', { name: '1 of 42 edited' })).toBeInTheDocument()

    await user.click(screen.getByRole('button', { name: 'Undo · +1 edited, Pumpfun' }))
    expect(await screen.findByRole('heading', { name: '0 of 42 edited' })).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Undo · +1 filmed, Pumpfun' })).toBeInTheDocument()
  })

  it('marks a whole amount from More, and is done when everything is edited', async () => {
    const user = userEvent.setup()
    await start(user)
    for (const name of ['Pumpfun', 'Vaza']) {
      const row = screen.getByText(name, { selector: 'li span' }).closest('li')!
      await user.click(within(row).getByRole('button', { name: 'More' }))
      await user.click(within(row).getAllByRole('button', { name: 'Add' })[0])
      await waitFor(() => expect(within(row).getAllByRole('button', { name: 'Add' })[1]).toBeEnabled())
      await user.click(within(row).getAllByRole('button', { name: 'Add' })[1])
    }
    expect(await screen.findByRole('heading', { name: 'Batch done' })).toBeInTheDocument()
  })

  it('ends only on a second tap, and never touches a video', async () => {
    const user = userEvent.setup()
    await start(user)
    await user.click(screen.getByRole('button', { name: 'Pumpfun: +1 filmed' }))
    await user.click(screen.getByRole('button', { name: 'End batch' }))
    await user.click(screen.getByRole('button', { name: 'Tap again to end the batch' }))
    expect(await screen.findByRole('heading', { name: 'Plan the batch' })).toBeInTheDocument()
    expect(await adapter.listVideos()).toHaveLength(0)
  })
})

describe("TODAY's batch line", () => {
  const renderLine = () =>
    render(
      <DataContext.Provider value={adapter}>
        <MemoryRouter>
          <BatchLine today={localToday()} />
        </MemoryRouter>
      </DataContext.Provider>,
    )

  it('offers to plan one when there is none, and shows how many are edited when there is', async () => {
    const first = renderLine()
    expect(await screen.findByRole('link', { name: /Plan a batch/ })).toHaveAttribute('href', '/batch')
    first.unmount()

    const campaigns = await adapter.listCampaigns()
    const today = localToday()
    const batch = await adapter.startBatch({
      first_day: today,
      last_day: today,
      plan: campaigns.map((c) => ({ campaign_id: c.id, videos: c.name === 'Nansen' ? 0 : 2 })),
    })
    const vaza = campaigns.find((c) => c.name === 'Vaza')!
    await adapter.markBatch({ batch_id: batch.id, campaign_id: vaza.id, stage: 'filmed', videos: 2 })
    await adapter.markBatch({ batch_id: batch.id, campaign_id: vaza.id, stage: 'edited', videos: 1 })
    renderLine()
    expect(await screen.findByRole('link', { name: /1 of 4 edited/ })).toHaveAttribute('href', '/batch')
  })
})
