// A paused student: the whole app is the paused page, nothing is sent or
// taken, nothing on the device is lost, and it all carries on when he turns
// them back on.

import 'fake-indexeddb/auto'
import { render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { IDBFactory } from 'fake-indexeddb'
import { MemoryRouter, Route, Routes } from 'react-router-dom'
import { beforeEach, describe, expect, it, vi } from 'vitest'

import { App } from '../App'
import type { DataAdapter } from '../data'
import { DataContext } from '../data/context'
import { LocalDatabase } from '../data/local/db'
import { LocalAdapter } from '../data/local/LocalAdapter'
import { AuthProvider } from './AuthProvider'

const USER = '11111111-1111-4111-8111-111111111111'
const CURSOR = 'ugc-planner.sync_cursor'

type Answer = { data: unknown; error: { code?: string; message: string } | null }
let answer: Answer
let session: { user: { id: string; email: string }; expires_at: number } | null
const pushed: string[] = []
const pulled: string[] = []

/** Just enough of supabase-js: a push is recorded, a pull finds nothing new. */
const client = {
  auth: {
    getSession: async () => ({ data: { session } }),
    onAuthStateChange: () => ({ data: { subscription: { unsubscribe: () => {} } } }),
    updateUser: async () => ({}),
  },
  rpc: vi.fn(async () => answer),
  functions: { invoke: async () => ({ data: { enabled: false }, error: null }) },
  from: (table: string) => {
    const read = {
      gt: () => read,
      order: async () => {
        pulled.push(table)
        return { data: [], error: null }
      },
    }
    const write = async () => {
      pushed.push(table)
      return { error: null }
    }
    return { select: () => read, upsert: write, insert: write, delete: () => ({ eq: write }) }
  },
}

vi.mock('./auth', () => ({
  getSupabaseClient: () => client,
  signIn: vi.fn(),
  signOut: vi.fn(async () => {
    session = null
  }),
}))

let adapter: DataAdapter

beforeEach(async () => {
  localStorage.clear()
  indexedDB = new IDBFactory()
  const db = new LocalDatabase(`paused-${crypto.randomUUID()}`)
  adapter = new LocalAdapter(db, USER)
  await db.open()
  await adapter.createCampaign({ name: 'Vertus', company: null, default_setup: null, pay_per_video_cents: null, cycle_size: null })
  session = { user: { id: USER, email: 'sam@example.com' }, expires_at: Math.floor(Date.now() / 1000) + 3600 }
  answer = { data: false, error: null }
  pushed.length = 0
  pulled.length = 0
  client.rpc.mockClear()
})

function renderApp(path = '/settings') {
  return render(
    <DataContext.Provider value={adapter}>
      <AuthProvider>
        <MemoryRouter initialEntries={[path]}>
          <Routes>
            <Route path="/" element={<App />}>
              <Route path="*" element={<p>The planner</p>} />
            </Route>
          </Routes>
        </MemoryRouter>
      </AuthProvider>
    </DataContext.Provider>,
  )
}

const PAUSED = { name: 'Your access is paused' }

describe('a student whose access is paused', () => {
  it('sees the paused page instead of the planner, and nothing syncs', async () => {
    answer = { data: true, error: null }
    const waiting = (await adapter.listPendingWrites()).length
    expect(waiting).toBeGreaterThan(0)
    renderApp()

    expect(await screen.findByRole('heading', PAUSED)).toBeInTheDocument()
    expect(screen.queryByText('The planner')).toBeNull()
    expect(screen.queryByRole('navigation')).toBeNull()
    expect(pushed).toEqual([])
    expect(pulled).toEqual([])
    // Kept: still queued, and the next pull still starts where it should.
    expect(await adapter.listPendingWrites()).toHaveLength(waiting)
    expect(localStorage.getItem(CURSOR)).toBeNull()
  })

  it('gets everything back when he resumes them, and what waited goes up', async () => {
    const user = userEvent.setup()
    answer = { data: true, error: null }
    renderApp()
    await user.click(await screen.findByRole('button', { name: 'Check again' }))
    expect(await screen.findByText('Still paused.')).toBeInTheDocument()

    answer = { data: false, error: null }
    await user.click(screen.getByRole('button', { name: 'Check again' }))
    expect(await screen.findByText('The planner')).toBeInTheDocument()
    await waitFor(() => expect(pushed).toContain('campaigns'))
    await waitFor(async () => expect(await adapter.listPendingWrites()).toHaveLength(0))
    expect((await adapter.listCampaigns()).map((c) => c.name)).toEqual(['Vertus'])
  })

  it('stays paused after a reload with no connection, and after signing out', async () => {
    const user = userEvent.setup()
    answer = { data: true, error: null }
    const first = renderApp()
    await screen.findByRole('heading', PAUSED)
    first.unmount()

    answer = { data: null, error: { message: 'Failed to fetch' } }
    renderApp()
    expect(screen.getByRole('heading', PAUSED)).toBeInTheDocument()
    await user.click(await screen.findByRole('button', { name: 'Check again' }))
    expect(await screen.findByText(/Couldn't check/)).toBeInTheDocument()

    await user.click(screen.getByRole('button', { name: 'Use another account' }))
    expect(await screen.findByRole('button', { name: 'Send link' })).toBeInTheDocument()
    expect(screen.getByRole('heading', PAUSED)).toBeInTheDocument()
    expect(screen.queryByText('The planner')).toBeNull()
  })
})

describe('everyone else', () => {
  it('opens the planner and syncs', async () => {
    renderApp()
    expect(await screen.findByText('The planner')).toBeInTheDocument()
    await waitFor(() => expect(pushed).toContain('campaigns'))
    expect(screen.queryByRole('heading', PAUSED)).toBeNull()
  })

  it('is never shut out by a server that cannot say - no migration yet, or no answer', async () => {
    answer = { data: null, error: { code: 'PGRST202', message: 'Could not find the function' } }
    const first = renderApp()
    await waitFor(() => expect(pushed).toContain('campaigns'))
    expect(screen.getByText('The planner')).toBeInTheDocument()
    first.unmount()

    answer = { data: null, error: { message: 'Failed to fetch' } }
    renderApp()
    await waitFor(() => expect(client.rpc.mock.calls.length).toBeGreaterThan(1))
    expect(await screen.findByText('The planner')).toBeInTheDocument()
  })
})
