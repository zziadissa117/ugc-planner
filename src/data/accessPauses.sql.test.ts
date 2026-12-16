// Runs docs/migrations/0034_access_pauses.sql against a real Postgres, as the
// signed-in student: a pause shuts every one of their tables, loses nothing,
// and touches nobody else.

import { PGlite } from '@electric-sql/pglite'
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest'

import SCHEMA from '../../docs/schema.sql?raw'
import MIGRATION_0015 from '../../docs/migrations/0015_ai_keys.sql?raw'
import { MIRRORED_TABLE_NAMES } from '.'

/** 0034, and every migration after it - a later one that adds a table has to
 *  lock it too. They are re-runnable, so each can run on the full schema. */
const MIGRATIONS = Object.entries(
  import.meta.glob<string>('../../docs/migrations/*.sql', { query: '?raw', import: 'default', eager: true }),
)
  .map(([path, sql]) => ({ number: Number(path.split('/').pop()!.slice(0, 4)), sql }))
  .filter((m) => m.number >= 34)
  .sort((a, b) => a.number - b.number)

const STUB = `
create schema if not exists auth;
create table auth.users (id uuid primary key);
create or replace function auth.uid() returns uuid language sql stable as $$
  select nullif(current_setting('request.jwt.claim.sub', true), '')::uuid
$$;
create role authenticated;
create role anon;
create role service_role;
create schema if not exists vault;
create table vault.decrypted_secrets (id uuid, decrypted_secret text);
create table vault.secrets (id uuid);
`
/** What Supabase gives every new table; the locked-down ones take it back. */
const GRANTS = `
grant usage on schema public, auth to authenticated, anon;
alter default privileges in schema public grant select, insert, update, delete on tables to authenticated, anon;
alter default privileges in schema public grant usage on sequences to authenticated, anon;
alter default privileges in schema public grant execute on functions to authenticated, anon;
`

const STUDENT = '11111111-1111-4111-8111-111111111111'
const OTHER = '22222222-2222-4222-8222-222222222222'
const OWNER = '33333333-3333-4333-8333-333333333333'

let db: PGlite

async function as<T>(userId: string, sql: string) {
  await db.exec(`set role authenticated; select set_config('request.jwt.claim.sub', '${userId}', false);`)
  try {
    return await db.query<T>(sql)
  } finally {
    await db.exec(`reset role; select set_config('request.jwt.claim.sub', '', false);`)
  }
}

const pause = (userId: string) => db.exec(`insert into access_pauses (user_id, paused_by) values ('${userId}', '${OWNER}')`)
const resume = (userId: string) => db.exec(`update access_pauses set resumed_at = now() where user_id = '${userId}' and resumed_at is null`)
const addCampaign = (userId: string, name: string) =>
  as<{ id: string }>(userId, `insert into campaigns (user_id, name) values ('${userId}', '${name}') returning id`)
const names = async (userId: string) =>
  (await as<{ name: string }>(userId, `select name from campaigns order by name`)).rows.map((r) => r.name)
const paused = async (userId: string) => (await as<{ p: boolean }>(userId, `select public.access_paused() as p`)).rows[0].p

/** The code a refused statement carries, which is what the sync reads. */
async function refusal(run: Promise<unknown>): Promise<string | undefined> {
  try {
    await run
  } catch (error) {
    return (error as { code?: string }).code
  }
  return 'not refused'
}

beforeAll(async () => {
  db = new PGlite()
  await db.exec(STUB)
  await db.exec(GRANTS)
  await db.exec(`insert into auth.users (id) values ('${STUDENT}'), ('${OTHER}'), ('${OWNER}')`)
  await db.exec(SCHEMA)
  await db.exec(MIGRATION_0015)
  // Twice: re-runnable.
  for (const { sql } of [...MIGRATIONS, ...MIGRATIONS]) await db.exec(sql)
}, 120_000)

afterAll(async () => {
  await db?.close()
})

beforeEach(async () => {
  await db.exec(`delete from access_pauses; delete from campaigns;`)
})

describe('docs/migrations/0034_access_pauses.sql', () => {
  it('locks every table the app syncs', async () => {
    const { rows } = await db.query<{ tablename: string }>(
      `select tablename from pg_policies where policyname = tablename || '_not_paused' and permissive = 'RESTRICTIVE' and cmd = 'ALL'`,
    )
    // A new synced table needs lock_when_paused('its_name') in its migration.
    expect(rows.map((r) => r.tablename).sort()).toEqual([...MIRRORED_TABLE_NAMES, 'user_ai_keys'].sort())
  })

  it('changes nothing for someone who is not paused', async () => {
    await addCampaign(STUDENT, 'Mine')
    await addCampaign(OTHER, 'Theirs')
    expect(await paused(STUDENT)).toBe(false)
    expect(await names(STUDENT)).toEqual(['Mine'])
    await expect(as(STUDENT, `insert into campaigns (user_id, name) values ('${OTHER}', 'Forged')`)).rejects.toThrow(/row-level security/)
  })

  it('refuses a paused student every read and write, with a code the sync waits on', async () => {
    const { rows } = await addCampaign(STUDENT, 'Mine')
    const id = rows[0].id
    await pause(STUDENT)

    expect(await paused(STUDENT)).toBe(true)
    expect(await refusal(as(STUDENT, `select * from campaigns`))).toBe('PT403')
    expect(await refusal(as(STUDENT, `insert into campaigns (user_id, name) values ('${STUDENT}', 'New')`))).toBe('PT403')
    expect(
      await refusal(
        as(STUDENT, `insert into campaigns (id, user_id, name) values ('${id}', '${STUDENT}', 'Edited') on conflict (id) do update set name = excluded.name`),
      ),
    ).toBe('PT403')
    expect(await refusal(as(STUDENT, `update campaigns set name = 'Edited' where id = '${id}'`))).toBe('PT403')
    // Quietly deleting nothing would drop the change from the device's queue.
    expect(await refusal(as(STUDENT, `delete from campaigns where id = '${id}'`))).toBe('PT403')
  })

  it('leaves everybody else alone', async () => {
    await addCampaign(OTHER, 'Theirs')
    await pause(STUDENT)
    expect(await paused(OTHER)).toBe(false)
    expect(await names(OTHER)).toEqual(['Theirs'])
    await addCampaign(OTHER, 'Theirs 2')
    expect(await names(OTHER)).toEqual(['Theirs', 'Theirs 2'])
  })

  it('deletes nothing: turned back on, it is all there', async () => {
    await addCampaign(STUDENT, 'Mine')
    await pause(STUDENT)
    // As the server sees it while the pause is on.
    expect((await db.query(`select name from campaigns where user_id = '${STUDENT}'`)).rows).toEqual([{ name: 'Mine' }])
    await resume(STUDENT)
    expect(await paused(STUDENT)).toBe(false)
    expect(await names(STUDENT)).toEqual(['Mine'])
    await addCampaign(STUDENT, 'Next')
    expect(await names(STUDENT)).toEqual(['Mine', 'Next'])
  })

  it('keeps one pause open at a time, and every past one', async () => {
    await pause(STUDENT)
    await expect(pause(STUDENT)).rejects.toThrow(/access_pauses_one_open/)
    await resume(STUDENT)
    await pause(STUDENT)
    expect((await db.query<{ n: number }>(`select count(*)::int as n from access_pauses`)).rows[0].n).toBe(2)
  })

  it('cannot be read, lifted or used from the browser', async () => {
    await pause(STUDENT)
    await expect(as(STUDENT, `select * from access_pauses`)).rejects.toThrow(/permission denied/)
    await expect(as(STUDENT, `update access_pauses set resumed_at = now()`)).rejects.toThrow(/permission denied/)
    await expect(as(STUDENT, `delete from access_pauses`)).rejects.toThrow(/permission denied/)
    await expect(as(STUDENT, `insert into access_pauses (user_id) values ('${OTHER}')`)).rejects.toThrow(/permission denied/)
    await expect(as(STUDENT, `select public.lock_when_paused('campaigns')`)).rejects.toThrow(/permission denied/)
    expect(await paused(STUDENT)).toBe(true)
  })
})
