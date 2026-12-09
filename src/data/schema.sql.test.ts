// Runs docs/schema.sql against a real Postgres.
//
// The schema is the authoritative shape of everything in the app, and until
// now nothing had ever executed it - it was checked by reading. PGlite is
// Postgres compiled to WASM, so this applies the actual DDL, with actual
// constraint enforcement, without needing Docker or a provisioned project.
//
// What this does NOT cover: Supabase's own machinery. auth.users and auth.uid()
// are stubbed below. RLS policies are mostly created but not exercised; the
// exception is coach_notes, whose whole point is a policy, and which is run as
// the `authenticated` role with a stubbed JWT claim (RLS_STUB). The HTTP layer
// still needs the real project.

import { PGlite } from '@electric-sql/pglite'
import { beforeAll, afterAll, describe, expect, it } from 'vitest'

// Imported as text rather than read off disk, so this runs the same file the
// type generator reads and needs no node filesystem types.
import SCHEMA from '../../docs/schema.sql?raw'
import MIGRATION_0002 from '../../docs/migrations/0002_phase_events_client_id.sql?raw'
import MIGRATION_0016 from '../../docs/migrations/0016_weekly_pay_payouts_earnings.sql?raw'
import MIGRATION_0018 from '../../docs/migrations/0018_campaign_archive.sql?raw'
import MIGRATION_0017 from '../../docs/migrations/0017_cutter_campaign_link.sql?raw'
import MIGRATION_0019 from '../../docs/migrations/0019_campaign_min_views.sql?raw'
import MIGRATION_0022 from '../../docs/migrations/0022_side_income.sql?raw'
import MIGRATION_0023 from '../../docs/migrations/0023_weekly_plan.sql?raw'
import MIGRATION_0024 from '../../docs/migrations/0024_trybe_and_ideate.sql?raw'
import MIGRATION_0025 from '../../docs/migrations/0025_coach_notes.sql?raw'
import MIGRATION_0027 from '../../docs/migrations/0027_batches.sql?raw'
import MIGRATION_0028 from '../../docs/migrations/0028_bottlenecks.sql?raw'
import MIGRATION_0029 from '../../docs/migrations/0029_warmup_marks.sql?raw'
import MIGRATION_0030 from '../../docs/migrations/0030_pay_models.sql?raw'
import MIGRATION_0031 from '../../docs/migrations/0031_campaign_kind.sql?raw'
import MIGRATION_0032 from '../../docs/migrations/0032_base_and_retainer.sql?raw'
import MIGRATION_0033 from '../../docs/migrations/0033_calendar.sql?raw'
import SCHEMA_BEFORE_0016 from '../../docs/migrations/fixtures/schema.before-0016.sql?raw'

/** The pieces Supabase supplies that plain Postgres does not. */
const SUPABASE_STUB = `
create schema if not exists auth;
create table auth.users (id uuid primary key);
create or replace function auth.uid() returns uuid language sql stable as $$
  select '11111111-1111-4111-8111-111111111111'::uuid
$$;
create role authenticated;
`

const USER = '11111111-1111-4111-8111-111111111111'

let db: PGlite

beforeAll(async () => {
  db = new PGlite()
  await db.exec(SUPABASE_STUB)
  await db.exec(`insert into auth.users (id) values ('${USER}')`)
  await db.exec(SCHEMA)
}, 120_000)

afterAll(async () => {
  await db?.close()
})

async function insertCampaign(overrides: Record<string, string> = {}) {
  const columns = { user_id: `'${USER}'`, name: `'Test'`, ...overrides }
  const keys = Object.keys(columns).join(', ')
  const values = Object.values(columns).join(', ')
  const result = await db.query<{ id: string }>(
    `insert into campaigns (${keys}) values (${values}) returning id`,
  )
  return result.rows[0].id
}

describe('docs/schema.sql', () => {
  it('applies cleanly to a real Postgres', async () => {
    const tables = await db.query<{ table_name: string }>(
      `select table_name from information_schema.tables
       where table_schema = 'public' order by table_name`,
    )
    expect(tables.rows.map((r) => r.table_name)).toEqual([
      'batch_marks',
      'batches',
      'bonus_claims',
      'bonus_tiers',
      'bottlenecks',
      'calendar_choices',
      'calendar_events',
      'campaign_accounts',
      'campaign_angles',
      'campaign_documents',
      'campaign_fields',
      'campaign_hooks',
      'campaign_payouts',
      'campaign_rules',
      'campaigns',
      'coach_notes',
      'earnings_events',
      'ideate_notes',
      'phase_events',
      'plan_blocks',
      'side_income',
      'time_estimates',
      'trybe_videos',
      'user_settings',
      'video_posts',
      'videos',
      'warmup_events',
      'warmup_marks',
      'work_sessions',
    ])
  })

  it('creates every enum the generated types are built from', async () => {
    const types = await db.query<{ typname: string }>(
      `select typname from pg_type where typtype = 'e' order by typname`,
    )
    expect(types.rows.map((r) => r.typname)).toEqual([
      'account_status',
      'approval_mode',
      'batch_stage',
      'campaign_kind',
      'currency_code',
      'document_kind',
      'earnings_source',
      'field_source',
      'hook_source',
      'pay_model',
      'payout_schedule',
      'plan_block_kind',
      'session_type',
      'setup_type',
      'side_income_source',
      'video_kind',
      'video_phase',
    ])
  })

  it('enables row level security on all mirrored tables', async () => {
    const rls = await db.query<{ relname: string }>(
      `select c.relname from pg_class c
       join pg_namespace n on n.oid = c.relnamespace
       where n.nspname = 'public' and c.relkind = 'r' and c.relrowsecurity`,
    )
    expect(rls.rows).toHaveLength(29)
  })

  it.each(['phase_events', 'warmup_events', 'earnings_events'])(
    'makes %s insert-and-select only, with no update or delete policy',
    async (table) => {
      const policies = await db.query<{ cmd: string }>(
        `select cmd from pg_policies where tablename = '${table}'`,
      )
      const commands = policies.rows.map((r) => r.cmd).sort()
      // History is appended to and read from. There is no policy that would
      // let it be edited or erased.
      expect(commands).toEqual(['INSERT', 'SELECT'])
    },
  )
})

describe('the constraints the local store mirrors', () => {
  it('refuses a negative rate', async () => {
    await expect(insertCampaign({ pay_per_video_cents: '-1' })).rejects.toThrow()
  })

  it('refuses a cycle size of zero', async () => {
    await expect(insertCampaign({ cycle_size: '0' })).rejects.toThrow()
  })

  it('refuses a posted video with no posted_at', async () => {
    const campaignId = await insertCampaign()
    await expect(
      db.exec(`insert into videos (user_id, campaign_id, phase)
               values ('${USER}', '${campaignId}', 'posted')`),
    ).rejects.toThrow()
  })

  it('accepts a posted video with no rate - unpriced, not free', async () => {
    const campaignId = await insertCampaign()
    // This is the posted_is_timestamped relaxation. It must hold in Postgres
    // exactly as it holds in the local store.
    await expect(
      db.exec(`insert into videos (user_id, campaign_id, phase, posted_at)
               values ('${USER}', '${campaignId}', 'posted', now())`),
    ).resolves.not.toThrow()
  })

  it('refuses a documented field with no quote', async () => {
    const campaignId = await insertCampaign()
    await expect(
      db.exec(`insert into campaign_fields (user_id, campaign_id, field_key, field_value, source, confirmed_at)
               values ('${USER}', '${campaignId}', 'rate', '3500', 'documented', now())`),
    ).rejects.toThrow()
  })

  it('refuses a parsed field that claims to be confirmed', async () => {
    const campaignId = await insertCampaign()
    await expect(
      db.exec(`insert into campaign_fields (user_id, campaign_id, field_key, field_value, source, source_quote, confirmed_at)
               values ('${USER}', '${campaignId}', 'rate', '3500', 'parsed_unreviewed', 'q', now())`),
    ).rejects.toThrow()
  })

  it('refuses a missing field that holds a value', async () => {
    const campaignId = await insertCampaign()
    await expect(
      db.exec(`insert into campaign_fields (user_id, campaign_id, field_key, field_value, source)
               values ('${USER}', '${campaignId}', 'rate', '3500', 'missing')`),
    ).rejects.toThrow()
  })

  it('refuses a second field row for the same key on one campaign', async () => {
    const campaignId = await insertCampaign()
    const insert = `insert into campaign_fields (user_id, campaign_id, field_key, source)
                    values ('${USER}', '${campaignId}', 'handle', 'user_entered')`
    await db.exec(insert)
    await expect(db.exec(insert)).rejects.toThrow()
  })

  it('refuses a warm-up session of zero minutes', async () => {
    const campaignId = await insertCampaign()
    await expect(
      db.exec(`insert into warmup_events (user_id, campaign_id, minutes)
               values ('${USER}', '${campaignId}', 0)`),
    ).rejects.toThrow()
  })

  it('refuses a bonus probability above 1', async () => {
    const campaignId = await insertCampaign()
    const video = await db.query<{ id: string }>(
      `insert into videos (user_id, campaign_id) values ('${USER}', '${campaignId}') returning id`,
    )
    const tier = await db.query<{ id: string }>(
      `insert into bonus_tiers (user_id, campaign_id, label, threshold_views, payout_cents)
       values ('${USER}', '${campaignId}', '50k', 50000, 5000) returning id`,
    )
    await expect(
      db.exec(`insert into bonus_claims (user_id, video_id, bonus_tier_id, probability)
               values ('${USER}', '${video.rows[0].id}', '${tier.rows[0].id}', 1.5)`),
    ).rejects.toThrow()
  })

  it('refuses received bonus money with no date', async () => {
    const campaignId = await insertCampaign()
    const video = await db.query<{ id: string }>(
      `insert into videos (user_id, campaign_id) values ('${USER}', '${campaignId}') returning id`,
    )
    const tier = await db.query<{ id: string }>(
      `insert into bonus_tiers (user_id, campaign_id, label, threshold_views, payout_cents)
       values ('${USER}', '${campaignId}', '100k', 100000, 10000) returning id`,
    )
    await expect(
      db.exec(`insert into bonus_claims (user_id, video_id, bonus_tier_id, received_cents)
               values ('${USER}', '${video.rows[0].id}', '${tier.rows[0].id}', 5000)`),
    ).rejects.toThrow()
  })

  it('defaults a bonus probability to zero', async () => {
    const campaignId = await insertCampaign()
    const video = await db.query<{ id: string }>(
      `insert into videos (user_id, campaign_id) values ('${USER}', '${campaignId}') returning id`,
    )
    const tier = await db.query<{ id: string }>(
      `insert into bonus_tiers (user_id, campaign_id, label, threshold_views, payout_cents)
       values ('${USER}', '${campaignId}', '50k', 50000, 5000) returning id`,
    )
    const claim = await db.query<{ probability: string }>(
      `insert into bonus_claims (user_id, video_id, bonus_tier_id)
       values ('${USER}', '${video.rows[0].id}', '${tier.rows[0].id}') returning probability`,
    )
    expect(Number(claim.rows[0].probability)).toBe(0)
  })

  it('refuses a second phase_event under the same client_id', async () => {
    const campaignId = await insertCampaign()
    const video = await db.query<{ id: string }>(
      `insert into videos (user_id, campaign_id) values ('${USER}', '${campaignId}') returning id`,
    )
    const key = '22222222-2222-4222-8222-222222222222'
    const insert = `insert into phase_events (user_id, video_id, to_phase, client_id)
                    values ('${USER}', '${video.rows[0].id}', 'filmed', '${key}')`

    await db.exec(insert)
    // A push that succeeded but whose response was lost is retried with the
    // same key. Postgres refuses it, and the sync target reads that refusal
    // as "already applied" - so the event exists exactly once.
    await expect(db.exec(insert)).rejects.toThrow()

    const count = await db.query<{ n: string }>(
      `select count(*) as n from phase_events where client_id = '${key}'`,
    )
    expect(Number(count.rows[0].n)).toBe(1)
  })

  it('mints a client_id when one is not supplied', async () => {
    const campaignId = await insertCampaign()
    const video = await db.query<{ id: string }>(
      `insert into videos (user_id, campaign_id) values ('${USER}', '${campaignId}') returning id`,
    )
    const event = await db.query<{ client_id: string | null }>(
      `insert into phase_events (user_id, video_id, to_phase)
       values ('${USER}', '${video.rows[0].id}', 'filmed') returning client_id`,
    )
    expect(event.rows[0].client_id).toMatch(/^[0-9a-f-]{36}$/)
  })

  it('ships the filmed-but-unedited opening count as null', async () => {
    const settings = await db.query<{ opening_unedited_count: number | null }>(
      `insert into user_settings (user_id) values ('${USER}')
       returning opening_unedited_count`,
    )
    expect(settings.rows[0].opening_unedited_count).toBeNull()
  })
})


describe('docs/migrations/0002_phase_events_client_id.sql', () => {
  /** schema.sql as it stood before the client_id column existed, so the
   *  migration can be applied to the thing it is actually written for: a
   *  database that already ran migration 0001 without it. */
  const SCHEMA_0001 = (() => {
    const start = SCHEMA.indexOf('  -- Client-generated idempotency key.')
    const end = SCHEMA.indexOf('  unique (user_id, client_id)')
    let withoutColumn =
      SCHEMA.slice(0, start) + SCHEMA.slice(end + '  unique (user_id, client_id)'.length)
    // The column left a trailing comma on the line above it.
    withoutColumn = withoutColumn.replace(
      'duration_seconds integer check (duration_seconds >= 0),',
      'duration_seconds integer check (duration_seconds >= 0)',
    )

    // warmup_events is migration 0003, later than the client_id column above.
    // A database that only ran 0001 has none of it - table, index, RLS or
    // policies - so all four are stripped the same way.
    return withoutColumn
      .replace(/\r?\n-- Every completed account warm-up session\.[\s\S]*?create index on warmup_events \(account_id, occurred_at\);\r?\n/, '\n')
      .replace(/\r?\nalter table warmup_events\s+enable row level security;/, '')
      .replace(/\r?\n-- warmup_events is append-only in exactly the same way\.[\s\S]*?create policy warmup_events_append on warmup_events for insert to authenticated\r?\n  with check \(user_id = \(select auth\.uid\(\)\)\);(?:\r?\n)?/, '\n')
  })()
  it('is written against a schema that really lacks the column', () => {
    // Guards the regex above: if it silently stopped matching, the migration
    // test below would be applying 0002 to a database that already has the
    // column and passing for the wrong reason.
    expect(SCHEMA).toContain('client_id')
    expect(SCHEMA_0001).not.toContain('client_id')
  })

  it('adds the column and the constraint to a database that ran 0001', async () => {
    const old = new PGlite()
    try {
      await old.exec(SUPABASE_STUB)
      await old.exec(`insert into auth.users (id) values ('${USER}')`)
      await old.exec(SCHEMA_0001)

      await old.exec(MIGRATION_0002)

      const campaign = await old.query<{ id: string }>(
        `insert into campaigns (user_id, name) values ('${USER}', 'T') returning id`,
      )
      const video = await old.query<{ id: string }>(
        `insert into videos (user_id, campaign_id) values ('${USER}', '${campaign.rows[0].id}') returning id`,
      )
      const key = '33333333-3333-4333-8333-333333333333'
      const insert = `insert into phase_events (user_id, video_id, to_phase, client_id)
                      values ('${USER}', '${video.rows[0].id}', 'filmed', '${key}')`

      await old.exec(insert)
      await expect(old.exec(insert)).rejects.toThrow()
    } finally {
      await old.close()
    }
  }, 120_000)
})


describe('earnings_events', () => {
  async function event(columns: Record<string, string>) {
    const campaign = await insertCampaign()
    const base: Record<string, string> = {
      user_id: `'${USER}'`,
      campaign_id: `'${campaign}'`,
      video_id: `'${crypto.randomUUID()}'`,
      platform: `'TikTok'`,
      earned_on: `'2026-10-02'`,
      ...columns,
    }
    return db.query(
      `insert into earnings_events (${Object.keys(base).join(', ')})
       values (${Object.values(base).join(', ')}) returning id`,
    )
  }

  it('records money earned, and its reversal', async () => {
    const checkoff = await event({ amount_cents: '3500', source: `'checkoff'` })
    const id = (checkoff.rows[0] as { id: string }).id
    await expect(
      event({ amount_cents: '-3500', source: `'reversal'`, reverses_id: `'${id}'` }),
    ).resolves.toBeDefined()
  })

  it('refuses a checkoff that takes money away', async () => {
    await expect(event({ amount_cents: '-1', source: `'checkoff'` })).rejects.toThrow()
  })

  it('refuses a reversal that adds money', async () => {
    const checkoff = await event({ amount_cents: '100', source: `'checkoff'` })
    const id = (checkoff.rows[0] as { id: string }).id
    await expect(
      event({ amount_cents: '100', source: `'reversal'`, reverses_id: `'${id}'` }),
    ).rejects.toThrow()
  })

  it('refuses a reversal that does not say what it undoes', async () => {
    await expect(event({ amount_cents: '-100', source: `'reversal'` })).rejects.toThrow()
  })
})

describe('campaign_payouts', () => {
  it('holds one row per campaign and due date', async () => {
    const campaign = await insertCampaign()
    const insert = `insert into campaign_payouts (user_id, campaign_id, due_date)
                    values ('${USER}', '${campaign}', '2026-10-15')`
    await db.exec(insert)
    await expect(db.exec(insert)).rejects.toThrow()
  })

  it('refuses a negative amount received', async () => {
    const campaign = await insertCampaign()
    await expect(
      db.exec(`insert into campaign_payouts (user_id, campaign_id, due_date, received_cents)
               values ('${USER}', '${campaign}', '2026-11-15', -1)`),
    ).rejects.toThrow()
  })
})

describe('side_income', () => {
  const insert = (amount: string, currency = `'CAD'`, source = `'detailing'`) =>
    db.exec(`insert into side_income (user_id, source, amount_cents, currency, earned_on)
             values ('${USER}', ${source}, ${amount}, ${currency}, '2026-11-02')`)

  it('takes a detailing or media maxing amount in USD or CAD', async () => {
    await insert('18000')
    await insert('5000', `'USD'`, `'media_maxing'`)
  })

  it('refuses nothing or less as an amount, and any other currency or source', async () => {
    await expect(insert('0')).rejects.toThrow()
    await expect(insert('-100')).rejects.toThrow()
    await expect(insert('100', `'EUR'`)).rejects.toThrow()
    await expect(insert('100', `'CAD'`, `'tutoring'`)).rejects.toThrow()
  })
})

describe('plan_blocks', () => {
  const insert = (kind: string, weekday: number, start: number, duration: number) =>
    db.exec(`insert into plan_blocks (user_id, kind, weekday, start_minute, duration_minutes)
             values ('${USER}', '${kind}', ${weekday}, ${start}, ${duration})`)

  it('takes a recording session on a weekday at a time', async () => {
    await insert('record', 0, 18 * 60, 120)
    await insert('ideate', 3, 10 * 60, 60)
  })

  it('refuses a day, a time or a length outside the week', async () => {
    await expect(insert('record', 7, 600, 60)).rejects.toThrow()
    await expect(insert('record', 0, 1440, 60)).rejects.toThrow()
    await expect(insert('record', 0, 600, 0)).rejects.toThrow()
    await expect(insert('lunch', 0, 600, 60)).rejects.toThrow()
  })

  it('takes only 1h, 1.5h, 2h or 3h a recording day on the settings', async () => {
    await expect(
      db.exec(`insert into user_settings (user_id, minutes_per_day) values ('${USER}', 45)`),
    ).rejects.toThrow()
  })
})

/** One policy, for every command, that lets a user at their own rows only.
 *  (schema.sql's loop names it <table>_owner_owner, a migration <table>_owner;
 *  what it allows is the same.) */
async function expectOwnerOnly(target: PGlite, table: string) {
  const policies = await target.query<{ cmd: string; qual: string; with_check: string }>(
    `select cmd, qual, with_check from pg_policies where tablename = '${table}'`,
  )
  expect(policies.rows).toHaveLength(1)
  const [policy] = policies.rows
  expect(policy.cmd).toBe('ALL')
  expect(policy.qual).toMatch(/user_id = \( SELECT auth\.uid\(\)/i)
  expect(policy.with_check).toMatch(/user_id = \( SELECT auth\.uid\(\)/i)
}

describe('trybe_videos', () => {
  it('takes one row a video, stamped now when no time is given', async () => {
    await db.exec(`insert into trybe_videos (user_id) values ('${USER}')`)
    await db.exec(`insert into trybe_videos (user_id, made_at) values ('${USER}', '2026-11-24T19:00:00Z')`)
    const rows = await db.query<{ made_at: unknown; updated_at: unknown }>(
      `select made_at, updated_at from trybe_videos where user_id = '${USER}'`,
    )
    expect(rows.rows.length).toBeGreaterThanOrEqual(2)
    expect(rows.rows.every((r) => r.made_at !== null && r.updated_at !== null)).toBe(true)
  })

  it('refuses a row with no time', async () => {
    await expect(
      db.exec(`insert into trybe_videos (user_id, made_at) values ('${USER}', null)`),
    ).rejects.toThrow()
  })

  it('is owner-only, like every other table', async () => {
    await expectOwnerOnly(db, 'trybe_videos')
  })
})

describe('ideate_notes', () => {
  // 2026-11-22 is a Sunday.
  const insert = (campaign: string, account: string, weekStart: string, body: string) =>
    db.exec(`insert into ideate_notes (user_id, campaign_id, account_id, week_start, body)
             values ('${USER}', '${campaign}', ${account}, '${weekStart}', ${body})`)

  async function account(campaign: string, platform = 'TikTok') {
    const result = await db.query<{ id: string }>(
      `insert into campaign_accounts (user_id, campaign_id, platform) values ('${USER}', '${campaign}', '${platform}') returning id`,
    )
    return result.rows[0].id
  }

  it('takes a note about an account, or about the whole campaign, for a week starting on Sunday', async () => {
    const campaign = await insertCampaign()
    const tiktok = await account(campaign)
    await insert(campaign, `'${tiktok}'`, '2026-11-22', `'Hook 2 held'`)
    await insert(campaign, 'null', '2026-11-22', `'Whole campaign'`)
    await insert(campaign, 'null', '2026-11-22', `repeat('a', 4000)`)
  })

  it('refuses a week that does not start on Sunday, an empty note and one over 4000 characters', async () => {
    const campaign = await insertCampaign()
    await expect(insert(campaign, 'null', '2026-11-23', `'Monday'`)).rejects.toThrow()
    await expect(insert(campaign, 'null', '2026-11-22', `''`)).rejects.toThrow()
    await expect(insert(campaign, 'null', '2026-11-22', `repeat('a', 4001)`)).rejects.toThrow()
    await expect(insert(campaign, 'null', '2026-11-22', 'null')).rejects.toThrow()
  })

  it('goes with its account, and with its campaign', async () => {
    const campaign = await insertCampaign()
    const tiktok = await account(campaign)
    await insert(campaign, `'${tiktok}'`, '2026-11-22', `'About TikTok'`)
    await insert(campaign, 'null', '2026-11-22', `'About the campaign'`)
    const count = async () =>
      (await db.query<{ n: number }>(`select count(*)::int as n from ideate_notes where campaign_id = '${campaign}'`)).rows[0].n

    await db.exec(`delete from campaign_accounts where id = '${tiktok}'`)
    expect(await count()).toBe(1)
    await db.exec(`delete from campaigns where id = '${campaign}'`)
    expect(await count()).toBe(0)
  })

  it('is owner-only, like every other table', async () => {
    await expectOwnerOnly(db, 'ideate_notes')
  })
})

describe('docs/migrations/0024_trybe_and_ideate.sql', () => {
  it('adds both tables to a database that ran everything before it, and can be run twice', async () => {
    const old = new PGlite()
    try {
      await old.exec(SUPABASE_STUB)
      await old.exec(`insert into auth.users (id) values ('${USER}')`)
      await old.exec(SCHEMA_BEFORE_0016)
      for (const migration of [MIGRATION_0016, MIGRATION_0017, MIGRATION_0018, MIGRATION_0019, MIGRATION_0022, MIGRATION_0023]) {
        await old.exec(migration)
      }
      await old.exec(MIGRATION_0024)
      await old.exec(MIGRATION_0024)

      await expectOwnerOnly(old, 'trybe_videos')
      await expectOwnerOnly(old, 'ideate_notes')
      await old.exec(`insert into trybe_videos (user_id) values ('${USER}')`)
      const campaign = await old.query<{ id: string }>(
        `insert into campaigns (user_id, name) values ('${USER}', 'Test') returning id`,
      )
      await old.exec(`insert into ideate_notes (user_id, campaign_id, week_start, body)
                      values ('${USER}', '${campaign.rows[0].id}', '2026-11-22', 'Whole campaign')`)
      await expect(
        old.exec(`insert into ideate_notes (user_id, campaign_id, week_start, body)
                  values ('${USER}', '${campaign.rows[0].id}', '2026-11-23', 'Monday')`),
      ).rejects.toThrow()
    } finally {
      await old.close()
    }
  }, 120_000)

  it('runs on a schema that already has it', async () => {
    const full = new PGlite()
    try {
      await full.exec(SUPABASE_STUB)
      await full.exec(SCHEMA)
      await full.exec(MIGRATION_0024)
    } finally {
      await full.close()
    }
  }, 120_000)
})

describe('batches and batch_marks', () => {
  async function batchWithCampaign(target: PGlite = db) {
    const campaign = await target.query<{ id: string }>(
      `insert into campaigns (user_id, name) values ('${USER}', 'Batch test') returning id`,
    )
    const batch = await target.query<{ id: string }>(
      `insert into batches (user_id, first_day, last_day) values ('${USER}', '2026-11-30', '2026-12-06') returning id`,
    )
    return { campaignId: campaign.rows[0].id, batchId: batch.rows[0].id }
  }
  const mark = (target: PGlite, ids: { campaignId: string; batchId: string }, stage: string, videos: number, undoes = 'null') =>
    target.query<{ id: string }>(
      `insert into batch_marks (user_id, batch_id, campaign_id, stage, videos, undoes)
       values ('${USER}', '${ids.batchId}', '${ids.campaignId}', '${stage}', ${videos}, ${undoes}) returning id`,
    )

  it('refuses a batch that ends before it starts', async () => {
    await expect(
      db.exec(`insert into batches (user_id, first_day, last_day) values ('${USER}', '2026-12-06', '2026-11-30')`),
    ).rejects.toThrow(/batch_days_in_order/)
  })

  it('takes planned changes of any sign, presses that add, and undos that take back what they name', async () => {
    const ids = await batchWithCampaign()
    await mark(db, ids, 'planned', 28)
    await mark(db, ids, 'planned', 0)
    await mark(db, ids, 'planned', -3)
    const press = await mark(db, ids, 'filmed', 1)
    await mark(db, ids, 'filmed', -1, `'${press.rows[0].id}'`)
    await expect(mark(db, ids, 'filmed', 0)).rejects.toThrow(/batch_mark_sign/)
    await expect(mark(db, ids, 'edited', -2)).rejects.toThrow(/batch_mark_sign/)
    await expect(mark(db, ids, 'filmed', 1, `'${press.rows[0].id}'`)).rejects.toThrow(/batch_mark_sign/)
  })

  it('goes with its batch and with its campaign', async () => {
    const ids = await batchWithCampaign()
    await mark(db, ids, 'planned', 7)
    await db.exec(`delete from batches where id = '${ids.batchId}'`)
    const left = await db.query(`select 1 from batch_marks where batch_id = '${ids.batchId}'`)
    expect(left.rows).toHaveLength(0)
  })

  it('is owner-only, like every other table', async () => {
    await expectOwnerOnly(db, 'batches')
    await expectOwnerOnly(db, 'batch_marks')
  })
})

describe('docs/migrations/0027_batches.sql', () => {
  it('adds both tables to a database that ran everything before it, and can be run twice', async () => {
    const old = new PGlite()
    try {
      await old.exec(SUPABASE_STUB)
      await old.exec(`insert into auth.users (id) values ('${USER}')`)
      await old.exec(SCHEMA_BEFORE_0016)
      for (const migration of [
        MIGRATION_0016,
        MIGRATION_0017,
        MIGRATION_0018,
        MIGRATION_0019,
        MIGRATION_0022,
        MIGRATION_0023,
        MIGRATION_0024,
        MIGRATION_0025,
      ]) {
        await old.exec(migration)
      }
      await old.exec(MIGRATION_0027)
      await old.exec(MIGRATION_0027)

      await expectOwnerOnly(old, 'batches')
      await expectOwnerOnly(old, 'batch_marks')
      const campaign = await old.query<{ id: string }>(
        `insert into campaigns (user_id, name) values ('${USER}', 'Test') returning id`,
      )
      const batch = await old.query<{ id: string }>(
        `insert into batches (user_id, first_day, last_day) values ('${USER}', '2026-11-30', '2026-12-06') returning id`,
      )
      await old.exec(`insert into batch_marks (user_id, batch_id, campaign_id, stage, videos)
                      values ('${USER}', '${batch.rows[0].id}', '${campaign.rows[0].id}', 'planned', 28)`)
    } finally {
      await old.close()
    }
  }, 120_000)

  it('runs on a schema that already has it', async () => {
    const full = new PGlite()
    try {
      await full.exec(SUPABASE_STUB)
      await full.exec(SCHEMA)
      await full.exec(MIGRATION_0027)
    } finally {
      await full.close()
    }
  }, 120_000)
})

describe('bottlenecks', () => {
  it('takes one line in his own words, solved or not, and refuses an empty one or one over 500 characters', async () => {
    await db.exec(`insert into bottlenecks (user_id, body) values ('${USER}', 'Hooks are weak on Pumpfun')`)
    await db.exec(`insert into bottlenecks (user_id, body, solved_at) values ('${USER}', 'Editing takes too long', now())`)
    await expect(db.exec(`insert into bottlenecks (user_id, body) values ('${USER}', '')`)).rejects.toThrow()
    await expect(db.exec(`insert into bottlenecks (user_id, body) values ('${USER}', repeat('x', 501))`)).rejects.toThrow()
  })

  it('is owner-only, like every other table', async () => {
    await expectOwnerOnly(db, 'bottlenecks')
  })
})

describe('docs/migrations/0028_bottlenecks.sql', () => {
  it('adds the table to a database that ran everything before it, and can be run twice', async () => {
    const old = new PGlite()
    try {
      await old.exec(SUPABASE_STUB)
      await old.exec(`insert into auth.users (id) values ('${USER}')`)
      await old.exec(SCHEMA_BEFORE_0016)
      for (const migration of [
        MIGRATION_0016,
        MIGRATION_0017,
        MIGRATION_0018,
        MIGRATION_0019,
        MIGRATION_0022,
        MIGRATION_0023,
        MIGRATION_0024,
        MIGRATION_0025,
        MIGRATION_0027,
      ]) {
        await old.exec(migration)
      }
      await old.exec(MIGRATION_0028)
      await old.exec(MIGRATION_0028)
      await expectOwnerOnly(old, 'bottlenecks')
      await old.exec(`insert into bottlenecks (user_id, body) values ('${USER}', 'Batch on Monday')`)
    } finally {
      await old.close()
    }
  }, 120_000)

  it('runs on a schema that already has it', async () => {
    const full = new PGlite()
    try {
      await full.exec(SUPABASE_STUB)
      await full.exec(SCHEMA)
      await full.exec(MIGRATION_0028)
    } finally {
      await full.close()
    }
  }, 120_000)
})

const WARMUP_CAMPAIGN = 'aaaaaaaa-0029-4000-8000-000000000001'
const WARMUP_ACCOUNT = 'aaaaaaaa-0029-4000-8000-000000000002'

describe('warmup_marks', () => {
  it("takes a tick and its un-tick for one account's step, and refuses an empty step or one over 40 characters", async () => {
    await db.exec(`insert into campaigns (id, user_id, name) values ('${WARMUP_CAMPAIGN}', '${USER}', 'Warm-up test')`)
    await db.exec(
      `insert into campaign_accounts (id, user_id, campaign_id, platform) values ('${WARMUP_ACCOUNT}', '${USER}', '${WARMUP_CAMPAIGN}', 'Instagram')`,
    )
    const insert = (step: string, done: boolean) =>
      db.exec(`insert into warmup_marks (user_id, account_id, step, done) values ('${USER}', '${WARMUP_ACCOUNT}', '${step}', ${done})`)
    await insert('profile', true)
    await insert('profile', false)
    await insert('skipped', true)
    await expect(insert('', true)).rejects.toThrow()
    await expect(insert('x'.repeat(41), true)).rejects.toThrow()
    const rows = await db.query<{ n: number }>(`select count(*)::int as n from warmup_marks where account_id = '${WARMUP_ACCOUNT}'`)
    expect(rows.rows[0].n).toBe(3)
  })

  it('goes with its account', async () => {
    await db.exec(`delete from campaign_accounts where id = '${WARMUP_ACCOUNT}'`)
    const rows = await db.query<{ n: number }>(`select count(*)::int as n from warmup_marks where account_id = '${WARMUP_ACCOUNT}'`)
    expect(rows.rows[0].n).toBe(0)
    await db.exec(`delete from campaigns where id = '${WARMUP_CAMPAIGN}'`)
  })

  it('is owner-only, like every other table', async () => {
    await expectOwnerOnly(db, 'warmup_marks')
  })
})

describe('docs/migrations/0029_warmup_marks.sql', () => {
  it('adds the table to a database that ran everything before it, and can be run twice', async () => {
    const old = new PGlite()
    try {
      await old.exec(SUPABASE_STUB)
      await old.exec(`insert into auth.users (id) values ('${USER}')`)
      await old.exec(SCHEMA_BEFORE_0016)
      for (const migration of [
        MIGRATION_0016,
        MIGRATION_0017,
        MIGRATION_0018,
        MIGRATION_0019,
        MIGRATION_0022,
        MIGRATION_0023,
        MIGRATION_0024,
        MIGRATION_0025,
        MIGRATION_0027,
        MIGRATION_0028,
      ]) {
        await old.exec(migration)
      }
      await old.exec(MIGRATION_0029)
      await old.exec(MIGRATION_0029)
      await expectOwnerOnly(old, 'warmup_marks')
    } finally {
      await old.close()
    }
  }, 120_000)

  it('runs on a schema that already has it', async () => {
    const full = new PGlite()
    try {
      await full.exec(SUPABASE_STUB)
      await full.exec(SCHEMA)
      await full.exec(MIGRATION_0029)
    } finally {
      await full.close()
    }
  }, 120_000)
})

describe('docs/migrations/0030_pay_models.sql', () => {
  it('makes every campaign already there Base, with nothing else saved, and can be run twice', async () => {
    const old = new PGlite()
    try {
      await old.exec(SUPABASE_STUB)
      await old.exec(`insert into auth.users (id) values ('${USER}')`)
      await old.exec(SCHEMA_BEFORE_0016)
      for (const migration of [
        MIGRATION_0016,
        MIGRATION_0017,
        MIGRATION_0018,
        MIGRATION_0019,
        MIGRATION_0022,
        MIGRATION_0023,
        MIGRATION_0024,
        MIGRATION_0025,
        MIGRATION_0027,
        MIGRATION_0028,
        MIGRATION_0029,
      ]) {
        await old.exec(migration)
      }
      await old.exec(`insert into campaigns (user_id, name, pay_per_video_cents) values ('${USER}', 'Before', 3500)`)
      await old.exec(MIGRATION_0030)
      await old.exec(MIGRATION_0030)

      const rows = await old.query<{ pay_model: string; cpm_cents: number | null; share_bps: number | null }>(
        `select pay_model, cpm_cents, share_bps from campaigns where name = 'Before'`,
      )
      expect(rows.rows).toEqual([{ pay_model: 'base', cpm_cents: null, share_bps: null }])
      await old.exec(`update campaigns set pay_model = 'gmv', share_bps = 1250 where name = 'Before'`)
      await expect(old.exec(`update campaigns set share_bps = 10001 where name = 'Before'`)).rejects.toThrow()
      await expect(old.exec(`update campaigns set cpm_cents = -1 where name = 'Before'`)).rejects.toThrow()
      await expect(old.exec(`update campaigns set pay_model = 'retainer' where name = 'Before'`)).rejects.toThrow()
    } finally {
      await old.close()
    }
  }, 120_000)

  it('runs on a schema that already has it', async () => {
    const full = new PGlite()
    try {
      await full.exec(SUPABASE_STUB)
      await full.exec(SCHEMA)
      await full.exec(MIGRATION_0030)
    } finally {
      await full.close()
    }
  }, 120_000)
})

describe('docs/migrations/0031_campaign_kind.sql', () => {
  it('makes every campaign already there media maxing, and can be run twice', async () => {
    const full = new PGlite()
    try {
      await full.exec(SUPABASE_STUB)
      await full.exec(`insert into auth.users (id) values ('${USER}')`)
      await full.exec(SCHEMA)
      await full.exec(`alter table campaigns drop column kind`)
      await full.exec(`drop type campaign_kind`)
      await full.exec(`insert into campaigns (user_id, name) values ('${USER}', 'Before')`)
      await full.exec(MIGRATION_0031)
      await full.exec(MIGRATION_0031)

      const rows = await full.query<{ kind: string }>(`select kind from campaigns where name = 'Before'`)
      expect(rows.rows).toEqual([{ kind: 'media_maxing' }])
      await full.exec(`update campaigns set kind = 'trybe' where name = 'Before'`)
      await expect(full.exec(`update campaigns set kind = 'ugc' where name = 'Before'`)).rejects.toThrow()
      await expect(full.exec(`update campaigns set kind = null where name = 'Before'`)).rejects.toThrow()
    } finally {
      await full.close()
    }
  }, 120_000)
})

describe('docs/migrations/0032_base_and_retainer.sql', () => {
  it('adds base and retainer, changes no campaign, and can be run twice', async () => {
    const full = new PGlite()
    try {
      await full.exec(SUPABASE_STUB)
      await full.exec(`insert into auth.users (id) values ('${USER}')`)
      await full.exec(SCHEMA)
      await full.exec(`alter table campaigns drop column kind`)
      await full.exec(`drop type campaign_kind`)
      await full.exec(MIGRATION_0031)
      await full.exec(`insert into campaigns (user_id, name, kind) values ('${USER}', 'Brand', 'trybe')`)
      await expect(full.exec(`update campaigns set kind = 'retainer'`)).rejects.toThrow()
      await full.exec(MIGRATION_0032)
      await full.exec(MIGRATION_0032)

      const rows = await full.query<{ kind: string }>(`select kind from campaigns`)
      expect(rows.rows).toEqual([{ kind: 'trybe' }])
      await full.exec(`update campaigns set kind = 'base'`)
      await full.exec(`update campaigns set kind = 'retainer'`)
      const values = await full.query<{ v: string }>(`select unnest(enum_range(null::campaign_kind))::text as v`)
      expect(values.rows.map((r) => r.v)).toEqual(['media_maxing', 'trybe', 'base', 'retainer'])
    } finally {
      await full.close()
    }
  }, 120_000)
})

describe('calendar_events and calendar_choices', () => {
  it('take a weekly thing or a dated one, never both or neither, ending by midnight', async () => {
    const insert = (values: string) =>
      db.exec(`insert into calendar_events (user_id, title, color, weekdays, on_date, start_minute, duration_minutes) values ('${USER}', ${values})`)
    await insert(`'Gym', '#2c9c5c', 33, null, 1140, 90`)
    await insert(`'Dentist', '#e2559b', null, '2026-12-17', 840, 60`)
    await insert(`'Late', '#e2559b', 127, null, 1380, 60`)
    await expect(insert(`'Both', '#e2559b', 1, '2026-12-17', 840, 60`)).rejects.toThrow(/calendar_event_when/)
    await expect(insert(`'Neither', '#e2559b', null, null, 840, 60`)).rejects.toThrow(/calendar_event_when/)
    await expect(insert(`'Past midnight', '#e2559b', 1, null, 1380, 61`)).rejects.toThrow(/midnight/)
    await expect(insert(`'Bad color', 'pink', 1, null, 840, 60`)).rejects.toThrow()
    await expect(insert(`'', '#e2559b', 1, null, 840, 60`)).rejects.toThrow()
    await expect(insert(`'No day', '#e2559b', 0, null, 840, 60`)).rejects.toThrow()
  })

  it('keep a choice and its way back to usual', async () => {
    await db.exec(`insert into calendar_choices (user_id, name, value) values ('${USER}', 'color_trybe', '#e2559b'), ('${USER}', 'color_trybe', null)`)
    await expect(db.exec(`insert into calendar_choices (user_id, name, value) values ('${USER}', '', 'x')`)).rejects.toThrow()
  })

  it('are owner-only, like every other table', async () => {
    await expectOwnerOnly(db, 'calendar_events')
    await expectOwnerOnly(db, 'calendar_choices')
  })
})

/** auth.uid() the way Supabase defines it - the `sub` claim PostgREST sets on
 *  each request - so a test can act as one user and then another. Plus the
 *  grants Supabase gives `authenticated` on every table, so a refusal below is
 *  RLS refusing and not a missing grant. */
const RLS_STUB = `
create schema if not exists auth;
create table auth.users (id uuid primary key);
create or replace function auth.uid() returns uuid language sql stable as $$
  select nullif(current_setting('request.jwt.claim.sub', true), '')::uuid
$$;
create role authenticated;
`
const RLS_GRANTS = `
grant usage on schema public, auth to authenticated;
grant select, insert, update, delete on all tables in schema public to authenticated;
grant usage on all sequences in schema public to authenticated;
`

const COACH = '22222222-2222-4222-8222-222222222222'
const STRANGER = '33333333-3333-4333-8333-333333333333'

/** Runs `sql` as a signed-in user through the policies, then drops back to
 *  the superuser (which, like the service role, bypasses RLS). */
async function asUser<T>(target: PGlite, userId: string, sql: string) {
  await target.exec(`set role authenticated; select set_config('request.jwt.claim.sub', '${userId}', false);`)
  try {
    return await target.query<T>(sql)
  } finally {
    await target.exec(`reset role; select set_config('request.jwt.claim.sub', '', false);`)
  }
}

/** A Postgres with the RLS stub, the three users, and `ddl` applied. */
async function rlsDatabase(ddl: string[]): Promise<PGlite> {
  const target = new PGlite()
  await target.exec(RLS_STUB)
  await target.exec(`insert into auth.users (id) values ('${USER}'), ('${COACH}'), ('${STRANGER}')`)
  for (const sql of ddl) await target.exec(sql)
  await target.exec(RLS_GRANTS)
  return target
}

/** One policy: SELECT, for the student the note is for. Nothing that writes. */
async function expectSelectOnly(target: PGlite) {
  const policies = await target.query<{ policyname: string; cmd: string; qual: string; with_check: string | null }>(
    `select policyname, cmd, qual, with_check from pg_policies where tablename = 'coach_notes'`,
  )
  expect(policies.rows).toHaveLength(1)
  const [policy] = policies.rows
  expect(policy.policyname).toBe('coach_notes_read')
  expect(policy.cmd).toBe('SELECT')
  expect(policy.qual).toMatch(/user_id = \( SELECT auth\.uid\(\)/i)
  expect(policy.with_check).toBeNull()
}

/** The student reads their own note and can do nothing else to it; nobody
 *  else - not another student, not the coach through the API - reads it. */
async function expectStudentReadsOnly(target: PGlite) {
  const written = await target.query<{ id: string }>(
    `insert into coach_notes (user_id, author_id, body) values ('${USER}', '${COACH}', 'Lead with the product') returning id`,
  )
  const id = written.rows[0].id

  const mine = await asUser<{ id: string; body: string }>(target, USER, `select id, body from coach_notes`)
  expect(mine.rows).toEqual([{ id, body: 'Lead with the product' }])

  await expect(
    asUser(target, USER, `insert into coach_notes (user_id, author_id, body) values ('${USER}', '${USER}', 'Forged')`),
  ).rejects.toThrow(/row-level security/)
  // No UPDATE or DELETE policy: the row is invisible to both, so they touch nothing.
  const updated = await asUser(target, USER, `update coach_notes set body = 'Changed' where id = '${id}'`)
  expect(updated.affectedRows ?? 0).toBe(0)
  const deleted = await asUser(target, USER, `delete from coach_notes where id = '${id}'`)
  expect(deleted.affectedRows ?? 0).toBe(0)

  expect((await asUser(target, STRANGER, `select id from coach_notes`)).rows).toEqual([])
  expect((await asUser(target, COACH, `select id from coach_notes`)).rows).toEqual([])
  await expect(
    asUser(target, COACH, `insert into coach_notes (user_id, author_id, body) values ('${USER}', '${COACH}', 'Through the API')`),
  ).rejects.toThrow(/row-level security/)

  // Untouched, as the server (bypassing RLS) sees it.
  const after = await target.query<{ body: string }>(`select body from coach_notes`)
  expect(after.rows).toEqual([{ body: 'Lead with the product' }])
}

describe('coach_notes', () => {
  // 2026-11-22 is a Sunday.
  const insert = (columns: Record<string, string>) => {
    const all = { user_id: `'${USER}'`, author_id: `'${USER}'`, body: `'A note'`, ...columns }
    return db.exec(`insert into coach_notes (${Object.keys(all).join(', ')}) values (${Object.values(all).join(', ')})`)
  }

  it('takes a note about a campaign, a video, a week - or none of them', async () => {
    const campaign = await insertCampaign()
    await insert({})
    await insert({ campaign_id: `'${campaign}'` })
    await insert({ post_id: `'post-1'`, post_url: `'https://www.tiktok.com/@v/video/1'` })
    await insert({ week_start: `'2026-11-22'` })
    await insert({ body: `repeat('a', 4000)` })
    const defaults = await db.query<{ created_at: unknown; updated_at: unknown; week_start: unknown }>(
      `select created_at, updated_at, week_start from coach_notes where user_id = '${USER}' limit 1`,
    )
    expect(defaults.rows[0].created_at).not.toBeNull()
    expect(defaults.rows[0].updated_at).not.toBeNull()
  })

  it('refuses a week that does not start on Sunday, an empty note, one over 4000 characters, and no author', async () => {
    await expect(insert({ week_start: `'2026-11-23'` })).rejects.toThrow()
    await expect(insert({ body: `''` })).rejects.toThrow()
    await expect(insert({ body: `repeat('a', 4001)` })).rejects.toThrow()
    await expect(insert({ body: 'null' })).rejects.toThrow()
    await expect(insert({ author_id: 'null' })).rejects.toThrow()
  })

  it('goes with its campaign', async () => {
    const campaign = await insertCampaign()
    await insert({ campaign_id: `'${campaign}'`, body: `'About the campaign'` })
    const count = async () =>
      (await db.query<{ n: number }>(`select count(*)::int as n from coach_notes where campaign_id = '${campaign}'`)).rows[0].n
    expect(await count()).toBe(1)
    await db.exec(`delete from campaigns where id = '${campaign}'`)
    expect(await count()).toBe(0)
  })

  it('has one policy, SELECT for the student, and nothing that writes', async () => {
    await expectSelectOnly(db)
  })

  it('lets the student read their own note and nothing more, and nobody else read it', async () => {
    const target = await rlsDatabase([SCHEMA])
    try {
      await expectStudentReadsOnly(target)
    } finally {
      await target.close()
    }
  }, 120_000)
})

describe('docs/migrations/0025_coach_notes.sql', () => {
  it('adds the table to a database at 0024, can be run twice, and leaves it read-only for the student', async () => {
    const old = await rlsDatabase([
      SCHEMA_BEFORE_0016,
      MIGRATION_0016,
      MIGRATION_0017,
      MIGRATION_0018,
      MIGRATION_0019,
      MIGRATION_0022,
      MIGRATION_0023,
      MIGRATION_0024,
    ])
    try {
      await old.exec(MIGRATION_0025)
      await old.exec(MIGRATION_0025)
      // The grants again: Supabase gives them to every new table.
      await old.exec(RLS_GRANTS)

      await expectSelectOnly(old)
      await expectStudentReadsOnly(old)
      await expect(
        old.exec(`insert into coach_notes (user_id, author_id, week_start, body)
                  values ('${USER}', '${COACH}', '2026-11-23', 'Monday')`),
      ).rejects.toThrow()
    } finally {
      await old.close()
    }
  }, 120_000)

  it('runs on a schema that already has it', async () => {
    const full = new PGlite()
    try {
      await full.exec(SUPABASE_STUB)
      await full.exec(SCHEMA)
      await full.exec(MIGRATION_0025)
      await expectSelectOnly(full)
    } finally {
      await full.close()
    }
  }, 120_000)
})

describe('docs/migrations/0022_side_income.sql', () => {
  it('adds the table to a database without it, and can be run twice', async () => {
    const fresh = new PGlite()
    try {
      await fresh.exec(SUPABASE_STUB)
      await fresh.exec(MIGRATION_0022)
      await fresh.exec(MIGRATION_0022)
      await fresh.exec(`insert into auth.users (id) values ('${USER}')`)
      await fresh.exec(`insert into side_income (user_id, source, amount_cents, currency, earned_on)
                        values ('${USER}', 'detailing', 18000, 'CAD', '2026-11-02')`)
    } finally {
      await fresh.close()
    }
  }, 120_000)

  it('runs on a schema that already has it', async () => {
    const full = new PGlite()
    try {
      await full.exec(SUPABASE_STUB)
      await full.exec(SCHEMA)
      await full.exec(MIGRATION_0022)
    } finally {
      await full.close()
    }
  }, 120_000)
})

describe('docs/migrations/0016_weekly_pay_payouts_earnings.sql', () => {
  it('migrates a database that ran everything before it: per day becomes per week x 7', async () => {
    const old = new PGlite()
    try {
      await old.exec(SUPABASE_STUB)
      await old.exec(`insert into auth.users (id) values ('${USER}')`)
      await old.exec(SCHEMA_BEFORE_0016)
      await old.exec(`insert into campaigns (user_id, name, daily_post_quota) values
        ('${USER}', 'Daily two', 2), ('${USER}', 'Nothing owed', 0)`)

      await old.exec(MIGRATION_0016)

      const rows = await old.query<{ name: string; posts_per_week: number; payout_schedule: string }>(
        `select name, posts_per_week, payout_schedule from campaigns order by name`,
      )
      expect(rows.rows).toEqual([
        { name: 'Daily two', posts_per_week: 14, payout_schedule: 'none' },
        { name: 'Nothing owed', posts_per_week: 0, payout_schedule: 'none' },
      ])
      const tables = await old.query<{ table_name: string }>(
        `select table_name from information_schema.tables
         where table_schema = 'public' and table_name in ('earnings_events', 'campaign_payouts')`,
      )
      expect(tables.rows).toHaveLength(2)
    } finally {
      await old.close()
    }
  }, 120_000)

  it('can be run twice, and on a schema that already has it', async () => {
    const again = new PGlite()
    try {
      await again.exec(SUPABASE_STUB)
      await again.exec(`insert into auth.users (id) values ('${USER}')`)
      await again.exec(SCHEMA)
      await again.exec(MIGRATION_0016)
      await again.exec(MIGRATION_0016)
    } finally {
      await again.close()
    }
  }, 120_000)

  it('leaves the same columns as schema.sql', async () => {
    const migrated = new PGlite()
    const columns = (target: PGlite) =>
      target.query<{ table_name: string; column_name: string; data_type: string; is_nullable: string }>(
        `select table_name, column_name, data_type, is_nullable from information_schema.columns
         where table_schema = 'public' order by table_name, column_name`,
      )
    try {
      await migrated.exec(SUPABASE_STUB)
      await migrated.exec(`insert into auth.users (id) values ('${USER}')`)
      await migrated.exec(SCHEMA_BEFORE_0016)
      await migrated.exec(MIGRATION_0016)
      // Later migrations, in order, so the comparison is against everything.
      await migrated.exec(MIGRATION_0017)
      await migrated.exec(MIGRATION_0017)
      await migrated.exec(MIGRATION_0018)
      await migrated.exec(MIGRATION_0018)
      await migrated.exec(MIGRATION_0019)
      await migrated.exec(MIGRATION_0019)
      await migrated.exec(MIGRATION_0022)
      await migrated.exec(MIGRATION_0022)
      await migrated.exec(MIGRATION_0023)
      await migrated.exec(MIGRATION_0023)
      await migrated.exec(MIGRATION_0024)
      await migrated.exec(MIGRATION_0024)
      await migrated.exec(MIGRATION_0025)
      await migrated.exec(MIGRATION_0025)
      await migrated.exec(MIGRATION_0027)
      await migrated.exec(MIGRATION_0027)
      await migrated.exec(MIGRATION_0028)
      await migrated.exec(MIGRATION_0028)
      await migrated.exec(MIGRATION_0029)
      await migrated.exec(MIGRATION_0029)
      await migrated.exec(MIGRATION_0030)
      await migrated.exec(MIGRATION_0030)
      await migrated.exec(MIGRATION_0031)
      await migrated.exec(MIGRATION_0031)
      await migrated.exec(MIGRATION_0032)
      await migrated.exec(MIGRATION_0032)
      await migrated.exec(MIGRATION_0033)
      await migrated.exec(MIGRATION_0033)
      // If the migration and schema.sql ever describe different tables, a
      // fresh project and an upgraded one would not be the same project.
      expect((await columns(migrated)).rows).toEqual((await columns(db)).rows)
    } finally {
      await migrated.close()
    }
  }, 120_000)
})
