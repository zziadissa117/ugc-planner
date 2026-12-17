// The warm-up checklist (migration 0029): the steps a new account gets, what
// is waiting on him today, and the marks behind every tick.

import 'fake-indexeddb/auto'
import { IDBFactory } from 'fake-indexeddb'
import { beforeEach, describe, expect, it } from 'vitest'

import { ConstraintError } from './constraints'
import { localDay } from './ideate'
import { DataError, LocalAdapter } from './local/LocalAdapter'
import { LocalDatabase } from './local/db'
import type { Campaign, CampaignAccount, WarmupMark } from './schema'
import { canPostFrom } from './warmup'
import {
  COUNTRIES_FIRST,
  COUNTRIES_TO_RESTRICT,
  WARMUP_PICKED,
  WARMUP_SKIPPED,
  chooseWarmup,
  latestMarks,
  loadWarmup,
  stepsFor,
  warmupAccounts,
  warmupDay,
  warmupStart,
  warmupToDo,
} from './warmupChecklist'

const USER = '11111111-1111-4111-8111-111111111111'

const campaign = (id: string, over: Partial<Campaign> = {}): Campaign =>
  ({ id, user_id: USER, name: id, is_active: true, archived_at: null, min_views: null, ...over }) as Campaign

// Noon local time on a day, so the local day is that day in any time zone.
const noon = (day: string) => new Date(`${day}T12:00:00`).toISOString()

const account = (id: string, platform: string, made: string, over: Partial<CampaignAccount> = {}): CampaignAccount =>
  ({
    id,
    user_id: USER,
    campaign_id: 'c1',
    platform,
    handle: id,
    is_active: true,
    sort_order: 0,
    created_at: noon(made),
    updated_at: noon(made),
    ...over,
  }) as CampaignAccount

let stamp = 0
const mark = (accountId: string, step: string, done = true): WarmupMark => {
  stamp += 1
  const at = new Date(Date.UTC(2026, 11, 1, 0, 0, stamp)).toISOString()
  return { id: `m${stamp}`, user_id: USER, account_id: accountId, step, done, made_at: at, updated_at: at }
}

/** He picked an account to warm up - or dropped it - on a day. */
const pick = (accountId: string, day = '2026-12-01', done = true): WarmupMark => ({
  ...mark(accountId, WARMUP_PICKED, done),
  made_at: noon(day),
})

const stateOf = (row: { steps: { step: { key: string }; state: string }[] }) =>
  Object.fromEntries(row.steps.map((s) => [s.step.key, s.state]))

describe('the steps', () => {
  it('gives Instagram, TikTok and Facebook a checklist and nothing else one', () => {
    expect(stepsFor('Instagram').map((s) => s.key)).toEqual([
      'profile',
      'creator',
      'postiz',
      'status',
      'countries',
      'session_1',
      'session_2',
      'warm_post_1',
      'warm_check_1',
      'first_post',
      'shown',
      'verdict',
    ])
    expect(stepsFor('TikTok').map((s) => s.key)).toEqual([
      'postiz',
      'profile',
      'status',
      'region',
      'session_1',
      'session_2',
      'warm_post_1',
      'warm_check_1',
      'first_post',
      'shown',
      'verdict',
    ])
    expect(stepsFor('Facebook')[0].key).toBe('page')
    expect(stepsFor('YouTube')).toEqual([])
    expect(stepsFor('X')).toEqual([])
  })

  it('puts the sessions on days 1 and 2, the warm-up post on day 3 and the verdict on day 14', () => {
    const days = Object.fromEntries(stepsFor('Instagram').map((s) => [s.key, s.day]))
    expect(days).toMatchObject({ session_1: 1, session_2: 2, warm_post_1: 3, warm_check_1: 4, verdict: 14 })
  })

  it('adds the account to Postiz on day 1, as early as each platform allows', () => {
    const keys = (platform: string) => stepsFor(platform).map((s) => s.key)
    // TikTok first; Facebook once the Page exists; Instagram once it is a
    // creator account, because Postiz needs a professional one.
    expect(keys('TikTok')[0]).toBe('postiz')
    expect(keys('Facebook').slice(0, 2)).toEqual(['page', 'postiz'])
    expect(keys('Instagram').indexOf('postiz')).toBe(keys('Instagram').indexOf('creator') + 1)
    for (const platform of ['Instagram', 'TikTok', 'Facebook']) {
      const step = stepsFor(platform).find((s) => s.key === 'postiz')
      expect(step).toMatchObject({ day: 1, label: 'Add it to Postiz ASAP' })
      expect(step?.optional).toBeUndefined()
      expect(step?.how?.[0]).toMatch(/Add Channel/)
    }
    expect(stepsFor('Facebook').find((s) => s.key === 'postiz')?.how?.join(' ')).toMatch(/Page/)
  })

  it('says how to switch to a creator account, on Instagram only', () => {
    const how = stepsFor('Instagram').find((s) => s.key === 'creator')?.how?.join(' ')
    expect(how).toMatch(/Account type and tools.*Switch to professional account.*Creator, not Business/)
    expect(stepsFor('TikTok').find((s) => s.key === 'profile')?.how?.join(' ')).toMatch(/Leave it a personal account/)
  })

  it('has no country block on TikTok, and country steps are only ever optional', () => {
    expect(stepsFor('TikTok').some((s) => s.key === 'countries')).toBe(false)
    for (const platform of ['Instagram', 'Facebook']) {
      expect(stepsFor(platform).find((s) => s.key === 'countries')).toMatchObject({ optional: true, countries: true })
    }
  })

  it('lists the countries biggest first, India at the top', () => {
    expect(COUNTRIES_TO_RESTRICT.slice(0, COUNTRIES_FIRST)).toEqual(['India', 'Indonesia', 'Brazil', 'Turkey', 'Mexico', 'Philippines'])
    expect(new Set(COUNTRIES_TO_RESTRICT).size).toBe(COUNTRIES_TO_RESTRICT.length)
  })
})

describe('which day an account is on', () => {
  const a = account('a', 'Instagram', '2026-10-01')
  const tick = (day: string, step = 'profile'): WarmupMark => ({ ...mark('a', step), made_at: noon(day) })

  it('is day 1 on the day it started and day 3 two days later, never below 1', () => {
    expect(warmupDay('2026-12-01', '2026-12-01')).toBe(1)
    expect(warmupDay('2026-12-01', '2026-12-03')).toBe(3)
    expect(warmupDay('2026-12-01', '2026-12-14')).toBe(14)
    expect(warmupDay('2026-12-05', '2026-12-01')).toBe(1)
  })

  it('starts the day he picks it, however long ago the account was added', () => {
    expect(warmupStart(a, [pick('a', '2026-12-04')])).toBe('2026-12-04')
  })

  it('starts over when it is dropped and picked again with nothing ticked', () => {
    expect(warmupStart(a, [pick('a', '2026-11-01'), pick('a', '2026-11-02', false), pick('a', '2026-12-04')])).toBe('2026-12-04')
  })

  it('goes on from where it was once something is ticked', () => {
    const marks = [pick('a', '2026-12-01'), tick('2026-12-02'), pick('a', '2026-12-03', false), pick('a', '2026-12-05')]
    expect(warmupStart(a, marks)).toBe('2026-12-01')
  })

  it('keeps counting from the day it was added on an account started before there was anything to pick', () => {
    const old = account('a', 'Instagram', '2026-11-28')
    expect(warmupStart(old, [tick('2026-11-29')])).toBe('2026-11-28')
    expect(warmupStart(old, [tick('2026-11-29'), pick('a', '2026-12-01', false), pick('a', '2026-12-02')])).toBe('2026-11-28')
  })
})

describe('what is waiting today', () => {
  const campaigns = [campaign('c1')]

  it('asks for the day-1 steps on day 1, never the optional one, and leaves the rest for later', () => {
    const { warming } = warmupAccounts({ accounts: [account('a', 'Instagram', '2026-12-01')], campaigns, marks: [pick('a')], posts: [], today: '2026-12-01' })
    expect(warming).toHaveLength(1)
    expect(stateOf(warming[0])).toEqual({
      profile: 'due',
      creator: 'due',
      postiz: 'due',
      status: 'due',
      countries: 'optional',
      session_1: 'due',
      session_2: 'later',
      warm_post_1: 'later',
      warm_check_1: 'later',
      first_post: 'later',
      shown: 'later',
      verdict: 'later',
    })
    expect(warming[0].toDo).toBe(5)
    expect(warmupToDo(warming)).toBe(5)
  })

  it('marks a step late once its day has passed, and takes a ticked one off the count', () => {
    const a = account('a', 'TikTok', '2026-12-01')
    const { warming } = warmupAccounts({
      accounts: [a],
      campaigns,
      marks: [pick('a'), mark('a', 'profile'), mark('a', 'session_1')],
      posts: [],
      today: '2026-12-02',
    })
    expect(stateOf(warming[0])).toMatchObject({ profile: 'done', postiz: 'late', status: 'late', region: 'late', session_1: 'done', session_2: 'due' })
    expect(warming[0].toDo).toBe(4)
  })

  it('goes by the latest mark, so an un-tick opens the step again', () => {
    const marks = [mark('a', 'profile', true), mark('a', 'profile', false)]
    expect(latestMarks(marks, 'a').get('profile')?.done).toBe(false)
    const { warming } = warmupAccounts({ accounts: [account('a', 'Instagram', '2026-12-01')], campaigns, marks, posts: [], today: '2026-12-01' })
    expect(stateOf(warming[0]).profile).toBe('due')
  })

  it('counts the first brand video as done the moment a post went out from the account', () => {
    const { warming } = warmupAccounts({
      accounts: [account('a', 'Instagram', '2026-12-01'), account('b', 'TikTok', '2026-12-01')],
      campaigns,
      marks: [pick('a'), pick('b')],
      posts: [{ account_id: 'a' }],
      today: '2026-12-03',
    })
    const [a, b] = warming
    expect(a.steps.find((s) => s.step.key === 'first_post')).toMatchObject({ state: 'done', byPost: true })
    expect(b.steps.find((s) => s.step.key === 'first_post')).toMatchObject({ state: 'later', byPost: false })
  })
})

// "On day 3 do a warm up post, if it performs good -> account ready, if not do
// another warm up post."
describe('the warm-up post', () => {
  const on = (day: string, step: string, done = true): WarmupMark => {
    stamp += 1
    return { id: `m${stamp}`, user_id: USER, account_id: 'a', step, done, made_at: noon(day), updated_at: noon(day) }
  }
  const at = (today: string, marks: WarmupMark[], posts: { account_id: string }[] = []) =>
    warmupAccounts({ accounts: [account('a', 'TikTok', '2026-12-01')], campaigns: [campaign('c1')], marks: [pick('a'), ...marks], posts, today }).warming[0]
  const warm = (row: ReturnType<typeof at>) =>
    Object.fromEntries(
      row.steps.filter((s) => s.step.key.startsWith('warm_') || s.step.key === 'first_post').map((s) => [s.step.key, s.state]),
    )

  it('is due on day 3, and the brand video waits for the account to be ready', () => {
    const row = at('2026-12-03', [])
    expect(warm(row)).toEqual({ warm_post_1: 'due', warm_check_1: 'later', first_post: 'later' })
    expect(row.steps.find((s) => s.step.key === 'first_post')?.day).toBeNull()
    expect(row.ready).toBe(false)
  })

  it('asks how it did the day after it went up, not the same day', () => {
    const up = [on('2026-12-03', 'warm_post_1')]
    expect(warm(at('2026-12-03', up))).toMatchObject({ warm_post_1: 'done', warm_check_1: 'later' })
    expect(warm(at('2026-12-04', up))).toMatchObject({ warm_check_1: 'due' })
    expect(warm(at('2026-12-05', up))).toMatchObject({ warm_check_1: 'late' })
  })

  it('good: the account is ready and the brand video is due that day, never already late', () => {
    const row = at('2026-12-08', [on('2026-12-07', 'warm_post_1'), on('2026-12-08', 'warm_good_1')])
    expect(row.ready).toBe(true)
    expect(warm(row)).toEqual({ warm_post_1: 'done', warm_check_1: 'done', first_post: 'due' })
    expect(row.steps.find((s) => s.step.key === 'shown')).toMatchObject({ state: 'later', day: 10 })
  })

  it('not good: another one is due that day, as many times as it takes', () => {
    const first = [on('2026-12-03', 'warm_post_1'), on('2026-12-04', 'warm_bad_1')]
    expect(warm(at('2026-12-04', first))).toEqual({
      warm_post_1: 'done',
      warm_check_1: 'done',
      warm_post_2: 'due',
      warm_check_2: 'later',
      first_post: 'later',
    })
    const second = [...first, on('2026-12-04', 'warm_post_2'), on('2026-12-05', 'warm_bad_2')]
    expect(warm(at('2026-12-05', second))).toMatchObject({ warm_check_2: 'done', warm_post_3: 'due' })
    expect(at('2026-12-06', [...second, on('2026-12-05', 'warm_post_3'), on('2026-12-06', 'warm_good_3')]).ready).toBe(true)
  })

  it('takes an answer back', () => {
    const row = at('2026-12-04', [on('2026-12-03', 'warm_post_1'), on('2026-12-04', 'warm_bad_1'), { ...on('2026-12-04', 'warm_bad_1', false), id: 'z' }])
    expect(warm(row)).toEqual({ warm_post_1: 'done', warm_check_1: 'due', first_post: 'later' })
  })

  it('is optional on an account already posting brand videos', () => {
    const row = at('2026-12-05', [], [{ account_id: 'a' }])
    expect(warm(row)).toEqual({ warm_post_1: 'optional', warm_check_1: 'optional', first_post: 'done' })
    expect(row.steps.find((s) => s.step.key === 'shown')?.state).toBe('due')
  })
})

// "I want to choose the accounts I want to warm up. Make it a feature that I
// can choose again."
describe('which accounts are on the list', () => {
  const campaigns = [campaign('c1'), campaign('c2')]
  const ids = (rows: { account: CampaignAccount }[]) => rows.map((r) => r.account.id)

  it('puts none there by itself, new or not, and offers every one that could be', () => {
    const { warming, choices } = warmupAccounts({
      accounts: [
        account('ig', 'Instagram', '2026-12-01'),
        account('yt', 'YouTube', '2026-12-01'),
        account('gone', 'TikTok', '2026-12-01', { is_active: false }),
        account('old', 'TikTok', '2026-10-01'),
        account('archived', 'Instagram', '2026-12-01', { campaign_id: 'c3' }),
      ],
      campaigns: [...campaigns, campaign('c3', { is_active: false, archived_at: noon('2026-12-01') })],
      marks: [],
      posts: [],
      today: '2026-12-01',
    })
    expect(warming).toEqual([])
    expect(ids(choices)).toEqual(['ig', 'old'])
    expect(choices.every((c) => !c.picked && !c.judged)).toBe(true)
  })

  it('has the ones he picked and no others, and an old one starts on day 1', () => {
    const { warming, choices } = warmupAccounts({
      accounts: [account('ig', 'Instagram', '2026-12-01'), account('old', 'TikTok', '2026-10-01')],
      campaigns,
      marks: [pick('old')],
      posts: [],
      today: '2026-12-01',
    })
    expect(ids(warming)).toEqual(['old'])
    expect(warming[0]).toMatchObject({ day: 1, toDo: 5 })
    expect(choices.map((c) => c.picked)).toEqual([false, true])
  })

  it('keeps one he had already started before there was anything to pick, until he drops it', () => {
    const base = { accounts: [account('a', 'Instagram', '2026-11-01')], campaigns, posts: [], today: '2026-12-01' }
    const started = warmupAccounts({ ...base, marks: [mark('a', 'profile')] })
    expect(ids(started.warming)).toEqual(['a'])
    expect(stateOf(started.warming[0]).verdict).toBe('late')
    // Un-ticking its only step does not take it away from under his thumb.
    expect(ids(warmupAccounts({ ...base, marks: [mark('a', 'profile'), mark('a', 'profile', false)] }).warming)).toEqual(['a'])
    expect(warmupAccounts({ ...base, marks: [mark('a', 'profile'), pick('a', '2026-12-01', false)] }).warming).toEqual([])
  })

  it('keeps one he had put aside off the list until he picks it', () => {
    const base = { accounts: [account('a', 'Instagram', '2026-12-01')], campaigns, posts: [], today: '2026-12-01' }
    expect(warmupAccounts({ ...base, marks: [mark('a', 'profile'), mark('a', WARMUP_SKIPPED)] }).warming).toEqual([])
    expect(ids(warmupAccounts({ ...base, marks: [mark('a', WARMUP_SKIPPED), pick('a')] }).warming)).toEqual(['a'])
  })

  it('takes it off once it is judged, and says so where it can be picked again', () => {
    const { warming, choices } = warmupAccounts({
      accounts: [account('a', 'Instagram', '2026-12-01')],
      campaigns,
      marks: [pick('a'), mark('a', 'verdict')],
      posts: [],
      today: '2026-12-14',
    })
    expect(warming).toEqual([])
    expect(choices).toMatchObject([{ picked: false, judged: true }])
  })

  it('lists them in the campaigns\' order and never moves one because of a tick', () => {
    const accounts = [
      account('b-tt', 'TikTok', '2026-12-01', { campaign_id: 'c2' }),
      account('a-tt', 'TikTok', '2026-12-01'),
      account('a-ig', 'Instagram', '2026-12-01'),
    ]
    const picks = accounts.map((a) => pick(a.id))
    const order = (marks: WarmupMark[]) =>
      warmupAccounts({ accounts, campaigns, marks: [...picks, ...marks], posts: [], today: '2026-12-01' }).warming.map((r) => r.account.id)
    expect(order([])).toEqual(['a-ig', 'a-tt', 'b-tt'])
    expect(order([mark('a-ig', 'profile'), mark('a-ig', 'creator'), mark('a-ig', 'status'), mark('a-ig', 'session_1')])).toEqual(['a-ig', 'a-tt', 'b-tt'])
  })
})

describe('in the store', () => {
  let adapter: LocalAdapter
  let accountId: string

  beforeEach(async () => {
    indexedDB = new IDBFactory()
    const db = new LocalDatabase(`warmup-checklist-${crypto.randomUUID()}`)
    adapter = new LocalAdapter(db, USER)
    await db.open()
    const made = await adapter.createCampaign({ name: 'Pumpfun', company: null, default_setup: 'face', posts_per_week: 7, pay_per_video_cents: 1000, cycle_size: null })
    accountId = (await adapter.addCampaignAccount({ campaign_id: made.id, platform: 'Instagram', handle: 'pump.daily' })).id
  })

  const queued = async () => (await adapter.listPendingWrites()).filter((w) => w.table_name === 'warmup_marks')

  it('adds a row for every tick and every un-tick, and queues each one', async () => {
    const tick = await adapter.markWarmupStep({ account_id: accountId, step: 'profile', done: true })
    expect(tick).toMatchObject({ user_id: USER, account_id: accountId, step: 'profile', done: true })
    await adapter.markWarmupStep({ account_id: accountId, step: 'profile', done: false })
    const marks = await adapter.listWarmupMarks()
    expect(marks.map((m) => m.done)).toEqual([true, false])
    // Two presses in the same millisecond still land in the order he tapped.
    expect(marks[1].made_at > marks[0].made_at).toBe(true)
    expect(await queued()).toHaveLength(2)
  })

  it('refuses a mark for an account that does not exist, and a step with no name', async () => {
    await expect(adapter.markWarmupStep({ account_id: crypto.randomUUID(), step: 'profile', done: true })).rejects.toThrow(DataError)
    await expect(adapter.markWarmupStep({ account_id: accountId, step: '' as never, done: true })).rejects.toThrow(ConstraintError)
    expect(await adapter.listWarmupMarks()).toHaveLength(0)
  })

  it('picks, drops and picks again, writing only what changed', async () => {
    const day = localDay(new Date().toISOString())
    const load = () => loadWarmup(adapter, day)
    const other = (await adapter.listCampaigns())[0]
    const second = await adapter.addCampaignAccount({ campaign_id: other.id, platform: 'TikTok', handle: 'pump.two' })

    const none = await load()
    expect(none.warming).toEqual([])
    expect(none.choices).toHaveLength(2)

    await chooseWarmup(adapter, none.choices, new Set([accountId]))
    const one = await load()
    expect(one.warming).toHaveLength(1)
    expect(one.warming[0]).toMatchObject({ day: 1, toDo: 5 })
    expect(await queued()).toHaveLength(1)

    await adapter.markWarmupStep({ account_id: accountId, step: 'session_1', done: true })
    expect((await load()).warming[0].toDo).toBe(4)

    await chooseWarmup(adapter, (await load()).choices, new Set([second.id]))
    expect((await load()).warming.map((r) => r.account.id)).toEqual([second.id])

    // What was ticked on it is still there when it comes back.
    await chooseWarmup(adapter, (await load()).choices, new Set([accountId, second.id]))
    const back = (await load()).warming.find((r) => r.account.id === accountId)
    expect(back?.toDo).toBe(4)

    const before = (await adapter.listWarmupMarks()).length
    await chooseWarmup(adapter, (await load()).choices, new Set([accountId, second.id]))
    expect(await adapter.listWarmupMarks()).toHaveLength(before)
  })

  it('opens a judged account again when it is picked', async () => {
    const day = localDay(new Date().toISOString())
    await chooseWarmup(adapter, (await loadWarmup(adapter, day)).choices, new Set([accountId]))
    await adapter.markWarmupStep({ account_id: accountId, step: 'verdict', done: true })
    const judged = await loadWarmup(adapter, day)
    expect(judged.warming).toEqual([])
    await chooseWarmup(adapter, judged.choices, new Set([accountId]))
    expect((await loadWarmup(adapter, day)).warming).toHaveLength(1)
  })

  it('never holds an account off posting, picked or not', async () => {
    const [row] = await adapter.listCampaignAccounts()
    expect(canPostFrom(row)).toBe(true)
  })

  it('goes into the backup', async () => {
    await adapter.markWarmupStep({ account_id: accountId, step: 'status', done: true })
    expect((await adapter.exportAll()).warmup_marks).toHaveLength(1)
  })
})
