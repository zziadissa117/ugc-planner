// DataAdapter over Dexie/IndexedDB.
//
// Every method writes locally and returns. Nothing here awaits a network call,
// because nothing here has one to await - and that stays true once
// SupabaseAdapter exists, because propagation is the outbox drain's job and it
// runs behind the user, never in front of them.
//
// Two things this file is responsible for that IndexedDB is not:
//   - the constraints from docs/schema.sql, enforced via ../constraints
//   - foreign keys, checked inside the transaction that needs them

import type { Table, Transaction } from 'dexie'

import type {
  AdvanceOptions,
  BackupSnapshot,
  CalendarEventInput,
  ClaimResult,
  DataAdapter,
  ImportResult,
  PendingWrite,
  ResetScope,
} from '../DataAdapter'
import { ConstraintError, assertRow, completeRow } from '../constraints'
import { DEFAULT_SETUP_SWITCH_MINUTES, DEFAULT_TIME_ESTIMATES } from '../defaults'
import {
  EARNINGS_HISTORY_START,
  liveCheckoffs,
  paysPerPlatform,
  tickAmountCents,
} from '../earnings'
import { baseRateCents } from '../payModel'
import { lastPress, openBatch, tallyOf } from '../batch'
import { nextPhase, previousPhase } from '../phases'
import { statusAfterWarmup, warmupCompletions } from '../warmup'
import type { WarmupMarkKey } from '../warmupChecklist'
import type {
  BonusClaim,
  BonusTier,
  Campaign,
  CampaignAccount,
  CampaignAngle,
  CampaignDocument,
  CampaignField,
  CampaignHook,
  CampaignPayout,
  CoachNote,
  IdeateNote,
  NewPlanBlock,
  NewSideIncome,
  PlanBlock,
  SideIncome,
  CampaignRule,
  EarningsEvent,
  Batch,
  BatchMark,
  BatchStage,
  Bottleneck,
  WarmupMark,
  CalendarChoice,
  CalendarEvent,
  NewBonusTier,
  NewCampaign,
  NewCampaignAccount,
  NewCampaignAngle,
  NewCampaignDocument,
  NewCampaignHook,
  NewCampaignRule,
  NewVideo,
  NewWorkSession,
  NewVideoPost,
  PhaseEvent,
  TableName,
  TimeEstimate,
  TrybeVideo,
  UserSettings,
  Video,
  VideoPhase,
  VideoPost,
  WarmupEvent,
  WorkSession,
} from '../schema'
import { LocalDatabase, MIRRORED_TABLES, PULL_ONLY_TABLES, type OutboxEntry } from './db'

/** Raised for things the schema cannot express: advancing past the end of a
 *  chain, a foreign key pointing at nothing, a row that is not there. */
export class DataError extends Error {
  constructor(message: string) {
    super(message)
    this.name = 'DataError'
  }
}

const USER_ID_KEY = 'ugc-planner.local_user_id'

/** Until Supabase Auth exists there is no real auth.uid(), but user_id is NOT
 *  NULL on every table and the local store mirrors the schema exactly. So one
 *  stable local id is minted on first run and used throughout. When sync
 *  arrives, these rows are rewritten once to the real account id. */
function localUserId(): string {
  try {
    const existing = localStorage.getItem(USER_ID_KEY)
    if (existing) return existing
    const minted = crypto.randomUUID()
    localStorage.setItem(USER_ID_KEY, minted)
    return minted
  } catch {
    // Private mode, or storage blocked. A per-session id still lets the app
    // run; IndexedDB is the store that actually matters.
    return '00000000-0000-4000-8000-000000000000'
  }
}

const now = (): string => new Date().toISOString()
const newId = (): string => crypto.randomUUID()

/** A uuid that is always the same for the same row and purpose: two devices
 *  writing the same follow-up row write one row, not two. */
async function derivedId(id: string, purpose: string): Promise<string> {
  const hash = new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(`${id}:${purpose}`)))
  hash[6] = (hash[6] & 0x0f) | 0x40
  hash[8] = (hash[8] & 0x3f) | 0x80
  const hex = Array.from(hash.slice(0, 16), (b) => b.toString(16).padStart(2, '0')).join('')
  return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-${hex.slice(12, 16)}-${hex.slice(16, 20)}-${hex.slice(20)}`
}

/** Today as YYYY-MM-DD in the user's own zone. The posting quota resets at his
 *  midnight, not at UTC's. */
export function localToday(date = new Date()): string {
  const y = date.getFullYear()
  const m = String(date.getMonth() + 1).padStart(2, '0')
  const d = String(date.getDate()).padStart(2, '0')
  return `${y}-${m}-${d}`
}

/** The two quota columns, kept in step.
 *
 *  `posts_per_week` is what the money side reads and what he edits;
 *  `daily_post_quota` is what the Post grid owes on a day, and is always
 *  ceil(posts_per_week / 7). A campaign written the old way - only a daily
 *  quota - gets a weekly one of seven times that, so nothing that still
 *  speaks per-day can leave the two disagreeing. Given both, they are taken as
 *  they are: whoever passes both has already decided. */
function quotaColumns(
  given: { daily_post_quota?: number; posts_per_week?: number },
  existing?: { daily_post_quota: number; posts_per_week: number },
): { daily_post_quota: number; posts_per_week: number } {
  const { daily_post_quota: daily, posts_per_week: weekly } = given
  if (weekly !== undefined && daily !== undefined) return { daily_post_quota: daily, posts_per_week: weekly }
  if (weekly !== undefined) return { daily_post_quota: Math.ceil(weekly / 7), posts_per_week: weekly }
  if (daily !== undefined) return { daily_post_quota: daily, posts_per_week: daily * 7 }
  return {
    daily_post_quota: existing?.daily_post_quota ?? 0,
    posts_per_week: existing?.posts_per_week ?? 0,
  }
}

/** History tables: rows are inserted and never updated or deleted. */
const APPEND_ONLY: ReadonlySet<TableName> = new Set<TableName>(['phase_events', 'warmup_events', 'earnings_events'])

export class LocalAdapter implements DataAdapter {
  private readonly db: LocalDatabase
  private userId: string

  constructor(db: LocalDatabase = new LocalDatabase(), userId: string = localUserId()) {
    this.db = db
    this.userId = userId
  }

  // --- Plumbing ----------------------------------------------------------

  /** Runs a transaction and guarantees the caller sees the error that was
   *  actually thrown.
   *
   *  When something throws after an await inside a Dexie transaction, the
   *  transaction aborts and the promise rejects with Dexie's abort error
   *  instead - it copies the original's `name` but not its prototype, so
   *  `instanceof ConstraintError` comes back false. That matters well beyond
   *  tests: the review screen has to tell "this row breaks a rule, show it in
   *  amber" apart from "the disk failed". So the original is captured on the
   *  way out and rethrown once the transaction has finished unwinding. */
  private async tx<T>(tables: Table[], body: (tx: Transaction) => Promise<T>): Promise<T> {
    let thrown: unknown
    let didThrow = false
    try {
      return await this.db.transaction('rw', tables, async (transaction) => {
        try {
          return await body(transaction)
        } catch (error) {
          thrown = error
          didThrow = true
          throw error
        }
      })
    } catch (error) {
      throw didThrow ? thrown : error
    }
  }

  /** Opens one transaction over every table and runs `body` inside it.
   *
   *  The adapter handed back is `this`. Dexie tracks the open transaction for
   *  the scope, so the per-method transactions the writes open individually
   *  join this one instead of starting their own - they are all subsets of it.
   *  So the existing methods need no transaction-aware variants, and a throw
   *  anywhere inside rolls back everything, including the outbox entries. */
  async runTransaction<T>(body: (adapter: DataAdapter) => Promise<T>): Promise<T> {
    return this.tx([...MIRRORED_TABLES.map((t) => this.db.table(t)), this.db._outbox], async () =>
      body(this),
    )
  }

  /** Queue a write for the server. Phase 9 drains this; today it is a record
   *  of what would be sent, which keeps every write path local-first now
   *  rather than after a rewrite later. */
  private enqueue(
    tx: Transaction,
    table_name: TableName,
    row_id: string,
    op: OutboxEntry['op'],
    payload: unknown,
  ): void {
    // The server writes these and RLS refuses every write from here, so a
    // queued one would sit stuck forever. Thrown, not skipped: it rolls back
    // the write it came with, and a path that tries this is a bug.
    if (PULL_ONLY_TABLES.has(table_name)) {
      throw new DataError(`${table_name} is written only by the server; this device never queues a write to it`)
    }
    // Fire-and-forget inside the transaction: it commits or rolls back with
    // the row it describes, so the queue can never disagree with the store.
    void tx.table('_outbox').add({
      table_name,
      row_id,
      op,
      payload,
      queued_at: now(),
      attempts: 0,
    } satisfies Omit<OutboxEntry, 'id'>)
  }

  /** IndexedDB has no foreign keys, so the ones that matter are checked here,
   *  inside the transaction doing the write. */
  private async requireRow(tx: Transaction, table: TableName, id: string): Promise<unknown> {
    const row = await tx.table(table).get(id)
    if (!row) throw new DataError(`${table} ${id} does not exist`)
    return row
  }

  // --- Campaigns ---------------------------------------------------------

  async listCampaigns(options?: { includeInactive?: boolean }): Promise<Campaign[]> {
    const all = await this.db.campaigns.toArray()
    const kept = options?.includeInactive ? all : all.filter((c) => c.is_active)
    return kept.sort((a, b) => a.name.localeCompare(b.name))
  }

  async getCampaign(id: string): Promise<Campaign | null> {
    return (await this.db.campaigns.get(id)) ?? null
  }

  async createCampaign(campaign: NewCampaign): Promise<Campaign> {
    const timestamp = now()
    const row: Campaign = {
      id: campaign.id ?? newId(),
      user_id: this.userId,
      name: campaign.name,
      company: campaign.company,
      is_active: campaign.is_active ?? true,
      approval_mode: campaign.approval_mode ?? 'none',
      default_setup: campaign.default_setup,
      ...quotaColumns(campaign),
      pay_per_video_cents: campaign.pay_per_video_cents,
      cycle_size: campaign.cycle_size,
      monthly_pay_override_cents: campaign.monthly_pay_override_cents ?? null,
      pays_per_platform: campaign.pays_per_platform ?? false,
      pay_model: campaign.pay_model ?? 'base',
      kind: campaign.kind ?? 'media_maxing',
      cpm_cents: campaign.cpm_cents ?? null,
      share_bps: campaign.share_bps ?? null,
      needs_submission: campaign.needs_submission ?? false,
      post_position: campaign.post_position ?? null,
      cutter_campaign_id: campaign.cutter_campaign_id ?? null,
      archived_at: campaign.archived_at ?? null,
      min_views: campaign.min_views ?? null,
      payout_schedule: campaign.payout_schedule ?? 'none',
      payout_date: campaign.payout_date ?? null,
      opening_post_count: campaign.opening_post_count ?? 0,
      brief_is_incomplete: campaign.brief_is_incomplete ?? false,
      created_at: campaign.created_at ?? timestamp,
      updated_at: campaign.updated_at ?? timestamp,
    }
    assertRow('campaigns', row)

    await this.tx([this.db.campaigns, this.db._outbox], async (tx) => {
      await tx.table('campaigns').add(row)
      this.enqueue(tx, 'campaigns', row.id, 'insert', row)
    })
    return row
  }

  async updateCampaign(
    id: string,
    patch: Partial<Omit<Campaign, 'id' | 'user_id'>>,
  ): Promise<Campaign> {
    return this.tx([this.db.campaigns, this.db.videos, this.db._outbox], async (tx) => {
      const existing = (await this.requireRow(tx, 'campaigns', id)) as Campaign
      const row: Campaign = { ...existing, ...patch, ...quotaColumns(patch, existing), updated_at: now() }
      assertRow('campaigns', row)
      await tx.table('campaigns').put(row)
      this.enqueue(tx, 'campaigns', id, 'update', row)

      // A campaign that had no rate now has one, so the posts made while it
      // had none can finally be priced. Same transaction: the rate and the
      // videos it explains land together or not at all.
      if (existing.pay_per_video_cents === null && row.pay_per_video_cents !== null) {
        await this.backfillWithin(tx, row)
      }

      return row
    })
  }

  async deleteCampaign(id: string): Promise<void> {
    await this.updateCampaign(id, { is_active: false })

    // Its accounts go with it. A campaign_account is not a thing on its own -
    // it is where THIS campaign posts - so leaving them active left handles
    // behind on the warm-up list for a campaign that no longer exists, with
    // nothing on any screen able to explain where they came from or get rid of
    // them. Soft, like the campaign itself and like deleteCampaignAccount:
    // sync pushes rows, and a row deleted locally pushes nothing.
    for (const account of await this.listCampaignAccounts(id)) {
      await this.updateCampaignAccount(account.id, { is_active: false })
    }
  }

  async archiveCampaign(id: string): Promise<void> {
    await this.updateCampaign(id, { is_active: false, archived_at: now() })
    // Its accounts go off the lists with it, the same as a delete, and are
    // brought back by restoreCampaign.
    for (const account of await this.listCampaignAccounts(id)) {
      await this.updateCampaignAccount(account.id, { is_active: false })
    }
  }

  async restoreCampaign(id: string): Promise<void> {
    const campaign = await this.getCampaign(id)
    if (!campaign?.archived_at) return
    const archivedAt = campaign.archived_at
    await this.updateCampaign(id, { is_active: true, archived_at: null })
    // The accounts the archive switched off: inactive, and changed at or after
    // the archive. One he had removed himself earlier was changed before it
    // and stays removed.
    const rows = await this.db.campaign_accounts.where('campaign_id').equals(id).toArray()
    for (const account of rows) {
      if (!account.is_active && account.updated_at >= archivedAt) {
        await this.updateCampaignAccount(account.id, { is_active: true })
      }
    }
  }

  async listArchivedCampaigns(): Promise<Campaign[]> {
    const all = await this.db.campaigns.toArray()
    return all.filter((c) => c.archived_at != null && !c.is_active).sort((a, b) => a.name.localeCompare(b.name))
  }

  async backfillUnpricedVideos(campaignId: string): Promise<number> {
    return this.tx([this.db.campaigns, this.db.videos, this.db._outbox], async (tx) => {
      const campaign = (await this.requireRow(tx, 'campaigns', campaignId)) as Campaign
      return this.backfillWithin(tx, campaign)
    })
  }

  /** Prices the campaign's posted-but-unpriced videos at its current rate.
   *
   *  The filter is the whole point: `rate_snapshot_cents === null` and nothing
   *  else. A video that already carries a snapshot keeps it forever, because
   *  that snapshot is what stops a rate change from rewriting what past work
   *  earned. This only ever fills in a blank. */
  private async backfillWithin(tx: Transaction, campaign: Campaign): Promise<number> {
    const rate = baseRateCents(campaign)
    if (rate === null) return 0

    const posted = (await tx
      .table('videos')
      .where('[campaign_id+phase]')
      .equals([campaign.id, 'posted'])
      .toArray()) as Video[]

    const unpriced = posted.filter((video) => video.rate_snapshot_cents === null)
    const timestamp = now()

    for (const video of unpriced) {
      const row: Video = {
        ...video,
        rate_snapshot_cents: rate,
        updated_at: timestamp,
      }
      assertRow('videos', row)
      await tx.table('videos').put(row)
      this.enqueue(tx, 'videos', row.id, 'update', row)
    }

    return unpriced.length
  }

  // --- Documents ---------------------------------------------------------

  async addCampaignDocument(document: NewCampaignDocument): Promise<CampaignDocument> {
    const row: CampaignDocument = {
      id: document.id ?? newId(),
      user_id: this.userId,
      campaign_id: document.campaign_id,
      kind: document.kind,
      filename: document.filename,
      raw_text: document.raw_text,
      uploaded_at: document.uploaded_at ?? now(),
    }
    assertRow('campaign_documents', row)

    await this.tx([this.db.campaign_documents,
      this.db.campaigns,
      this.db._outbox], async (tx) => {
        await this.requireRow(tx, 'campaigns', row.campaign_id)
        await tx.table('campaign_documents').add(row)
        this.enqueue(tx, 'campaign_documents', row.id, 'insert', row)
      })
    return row
  }

  async listCampaignDocuments(campaignId: string): Promise<CampaignDocument[]> {
    return this.db.campaign_documents.where('campaign_id').equals(campaignId).toArray()
  }

  // --- Fields ------------------------------------------------------------

  async listCampaignFields(campaignId: string): Promise<CampaignField[]> {
    return this.db.campaign_fields.where('campaign_id').equals(campaignId).toArray()
  }

  async setCampaignField(
    field: Omit<CampaignField, 'id' | 'user_id' | 'updated_at' | 'confirmed_at'>,
  ): Promise<CampaignField> {
    if (field.source === 'documented') {
      // Only a confirmation tap can produce a documented field, and it needs a
      // quote to back it. Writing one directly would let a parsed guess be
      // stored as though a human had checked it against the document.
      throw new DataError(
        'a field cannot be written as `documented` - confirm it via confirmCampaignField',
      )
    }

    return this.tx([this.db.campaign_fields,
      this.db.campaigns,
      this.db._outbox], async (tx) => {
        await this.requireRow(tx, 'campaigns', field.campaign_id)
        const existing = await tx
          .table('campaign_fields')
          .where('[campaign_id+field_key]')
          .equals([field.campaign_id, field.field_key])
          .first()

        const row: CampaignField = {
          id: (existing as CampaignField | undefined)?.id ?? newId(),
          user_id: this.userId,
          campaign_id: field.campaign_id,
          field_key: field.field_key,
          field_value: field.field_value,
          source: field.source,
          source_quote: field.source_quote,
          source_document_id: field.source_document_id,
          // Re-setting a field un-confirms it: the value changed, so whatever
          // was previously checked no longer describes what is stored.
          confirmed_at: null,
          updated_at: now(),
        }
        assertRow('campaign_fields', row)
        await tx.table('campaign_fields').put(row)
        this.enqueue(tx, 'campaign_fields', row.id, existing ? 'update' : 'insert', row)
        return row
      })
  }

  async confirmCampaignField(campaignId: string, fieldKey: string): Promise<CampaignField> {
    return this.tx([this.db.campaign_fields, this.db._outbox], async (tx) => {
      const existing = (await tx
        .table('campaign_fields')
        .where('[campaign_id+field_key]')
        .equals([campaignId, fieldKey])
        .first()) as CampaignField | undefined
      if (!existing) throw new DataError(`campaign_fields ${campaignId}/${fieldKey} does not exist`)

      if (existing.source === 'missing') {
        // There is nothing to confirm. A field nobody found stays "not saved
        // yet" until someone types a value into it.
        throw new DataError('a missing field has no value to confirm')
      }

      const row: CampaignField = {
        ...existing,
        // A quote means the value can be pointed at in the real document, so
        // it becomes DOCUMENTED. Without one it is only ever the user's own
        // word for it, which is user_entered - a real distinction, because
        // "documented rate" is a claim about a contract.
        source: existing.source_quote !== null ? 'documented' : 'user_entered',
        confirmed_at: now(),
        updated_at: now(),
      }
      assertRow('campaign_fields', row)
      await tx.table('campaign_fields').put(row)
      this.enqueue(tx, 'campaign_fields', row.id, 'update', row)
      return row
    })
  }

  // --- Angles and rules --------------------------------------------------

  async listCampaignAngles(campaignId: string): Promise<CampaignAngle[]> {
    const rows = await this.db.campaign_angles.where('campaign_id').equals(campaignId).toArray()
    return rows.sort((a, b) => a.sort_order - b.sort_order)
  }

  async addCampaignAngle(angle: NewCampaignAngle): Promise<CampaignAngle> {
    const row: CampaignAngle = {
      id: angle.id ?? newId(),
      user_id: this.userId,
      campaign_id: angle.campaign_id,
      label: angle.label,
      body: angle.body,
      family: angle.family,
      is_verified: angle.is_verified ?? false,
      sort_order: angle.sort_order ?? 0,
      updated_at: now(),
    }
    assertRow('campaign_angles', row)

    await this.tx([this.db.campaign_angles,
      this.db.campaigns,
      this.db._outbox], async (tx) => {
        await this.requireRow(tx, 'campaigns', row.campaign_id)
        await tx.table('campaign_angles').add(row)
        this.enqueue(tx, 'campaign_angles', row.id, 'insert', row)
      })
    return row
  }

  async listCampaignRules(campaignId: string): Promise<CampaignRule[]> {
    const rows = await this.db.campaign_rules.where('campaign_id').equals(campaignId).toArray()
    return rows.sort((a, b) => a.sort_order - b.sort_order)
  }

  async addCampaignRule(rule: NewCampaignRule): Promise<CampaignRule> {
    const row: CampaignRule = {
      id: rule.id ?? newId(),
      user_id: this.userId,
      campaign_id: rule.campaign_id,
      body: rule.body,
      is_verified: rule.is_verified ?? false,
      sort_order: rule.sort_order ?? 0,
      updated_at: now(),
    }
    assertRow('campaign_rules', row)

    await this.tx([this.db.campaign_rules,
      this.db.campaigns,
      this.db._outbox], async (tx) => {
        await this.requireRow(tx, 'campaigns', row.campaign_id)
        await tx.table('campaign_rules').add(row)
        this.enqueue(tx, 'campaign_rules', row.id, 'insert', row)
      })
    return row
  }

  // --- Videos ------------------------------------------------------------

  async listVideos(filter?: {
    campaignId?: string
    phases?: readonly VideoPhase[]
    owedForDate?: string
  }): Promise<Video[]> {
    let rows: Video[]
    if (filter?.campaignId) {
      rows = await this.db.videos.where('campaign_id').equals(filter.campaignId).toArray()
    } else if (filter?.owedForDate) {
      rows = await this.db.videos.where('owed_for_date').equals(filter.owedForDate).toArray()
    } else {
      rows = await this.db.videos.toArray()
    }

    if (filter?.phases) {
      const wanted = new Set(filter.phases)
      rows = rows.filter((v) => wanted.has(v.phase))
    }
    if (filter?.owedForDate && filter.campaignId) {
      rows = rows.filter((v) => v.owed_for_date === filter.owedForDate)
    }

    // Ordered by (created_at, id). The point is not the order itself but that
    // it cannot change: the NOW screen requires rows to hold still under a
    // thumb mid-tap, so the sort key must contain nothing a tap can alter -
    // not phase, not posted_at, not updated_at.
    //
    // created_at only has millisecond resolution, so videos created in the
    // same tick tie and fall back to id, which is a random UUID. That order is
    // arbitrary but fixed, which is all this needs to be. Anything that wants
    // a meaningful order - the fitting algorithm in phase 5 - sorts on top of
    // this rather than relying on it.
    return rows.sort((a, b) => {
      if (a.created_at !== b.created_at) return a.created_at < b.created_at ? -1 : 1
      return a.id < b.id ? -1 : a.id > b.id ? 1 : 0
    })
  }

  async getVideo(id: string): Promise<Video | null> {
    return (await this.db.videos.get(id)) ?? null
  }

  async createVideo(video: NewVideo): Promise<Video> {
    const timestamp = now()
    const row: Video = {
      id: video.id ?? newId(),
      user_id: this.userId,
      campaign_id: video.campaign_id,
      kind: video.kind ?? 'contracted',
      setup: video.setup,
      angle_id: video.angle_id,
      phase: video.phase ?? 'to_film',
      script: video.script,
      blocked_reason: video.blocked_reason,
      owed_for_date: video.owed_for_date,
      rate_snapshot_cents: video.rate_snapshot_cents,
      posted_at: video.posted_at,
      created_at: video.created_at ?? timestamp,
      updated_at: video.updated_at ?? timestamp,
    }
    assertRow('videos', row)

    await this.tx([this.db.videos,
      this.db.campaigns,
      this.db.phase_events,
      this.db._outbox], async (tx) => {
        await this.requireRow(tx, 'campaigns', row.campaign_id)
        await tx.table('videos').add(row)
        // The video entering the pipeline is itself history.
        const opening = {
          user_id: this.userId,
          video_id: row.id,
          from_phase: null,
          to_phase: row.phase,
          session: null,
          work_session_id: null,
          occurred_at: row.created_at,
          duration_seconds: null,
          // Minted here, before the row lands, so the same key travels with
          // every retry of the push that eventually carries it.
          client_id: newId(),
        }
        const openingId = await tx.table('phase_events').add(opening)
        // The row first, then the history that explains it. phase_events.video_id
        // is a foreign key, so an event pushed ahead of its video is rejected.
        this.enqueue(tx, 'videos', row.id, 'insert', row)
        // History is enqueued like any other write. Without this the log stays
        // on the device: phase_events would only ever reach the server via the
        // one-off sweep in claimRowsForUser, so every move made after sign-in
        // would be lost to the server, and MEASURED timings with it.
        this.enqueue(tx, 'phase_events', String(openingId), 'insert', {
          ...opening,
          id: openingId as number,
        })
      })
    return row
  }

  async updateVideo(
    id: string,
    patch: Partial<Omit<Video, 'id' | 'user_id' | 'campaign_id' | 'phase'>>,
  ): Promise<Video> {
    return this.tx([this.db.videos, this.db._outbox], async (tx) => {
      const existing = (await this.requireRow(tx, 'videos', id)) as Video
      const row: Video = { ...existing, ...patch, updated_at: now() }
      assertRow('videos', row)
      await tx.table('videos').put(row)
      this.enqueue(tx, 'videos', id, 'update', row)
      return row
    })
  }

  async advanceVideoPhase(id: string, options?: AdvanceOptions): Promise<Video> {
    return this.movePhase(id, 'forward', options)
  }

  async revertVideoPhase(id: string, options?: AdvanceOptions): Promise<Video> {
    return this.movePhase(id, 'back', options)
  }

  async markVideoPosted(id: string, options?: AdvanceOptions): Promise<Video> {
    return this.tx(
      [this.db.videos, this.db.campaigns, this.db.phase_events, this.db._outbox],
      async (tx) => {
        const video = (await this.requireRow(tx, 'videos', id)) as Video
        const campaign = (await this.requireRow(tx, 'campaigns', video.campaign_id)) as Campaign
        if (video.phase === 'posted') return video
        // Straight there from wherever it is. The event records the real jump
        // rather than inventing the intermediate steps he never told us about.
        return this.applyPhase(tx, video, campaign, 'posted', options)
      },
    )
  }

  async undoLastPhaseMove(id: string, options?: AdvanceOptions): Promise<Video> {
    return this.tx(
      [this.db.videos, this.db.campaigns, this.db.phase_events, this.db._outbox],
      async (tx) => {
        const video = (await this.requireRow(tx, 'videos', id)) as Video
        const campaign = (await this.requireRow(tx, 'campaigns', video.campaign_id)) as Campaign

        const events = (await tx
          .table('phase_events')
          .where('video_id')
          .equals(id)
          .toArray()) as PhaseEvent[]
        const last = events.sort((a, b) => a.id - b.id).at(-1)

        if (!last || last.from_phase === null) {
          // The only event with a null from_phase is the video's creation, and
          // undoing a video into not existing is not an undo.
          throw new DataError(`video ${id} has no phase move to undo`)
        }

        return this.applyPhase(tx, video, campaign, last.from_phase, options)
      },
    )
  }

  /** The one-tap interaction, and the only path that changes a video's phase.
   *  The row moves and its history row is written in the same transaction, so
   *  there is no state in which a video has advanced but the log does not say
   *  so. */
  private async movePhase(
    id: string,
    direction: 'forward' | 'back',
    options?: AdvanceOptions,
  ): Promise<Video> {
    return this.tx([this.db.videos,
      this.db.campaigns,
      this.db.phase_events,
      this.db._outbox], async (tx) => {
        const video = (await this.requireRow(tx, 'videos', id)) as Video
        const campaign = (await this.requireRow(tx, 'campaigns', video.campaign_id)) as Campaign

        const target =
          direction === 'forward'
            ? nextPhase(video.phase, campaign.approval_mode, video.kind)
            : previousPhase(video.phase, campaign.approval_mode, video.kind)

        if (target === null) {
          throw new DataError(
            direction === 'forward'
              ? `video ${id} is already at the end of its chain (${video.phase})`
              : `video ${id} is already at the start of its chain (${video.phase})`,
          )
        }

        return this.applyPhase(tx, video, campaign, target, options)
      })
  }

  /** Moves a video to `target` and appends the matching history row. Shared by
   *  the chain step, the skip straight to posted, and the undo, so all three
   *  handle the rate snapshot and the log identically. */
  private async applyPhase(
    tx: Transaction,
    video: Video,
    campaign: Campaign,
    target: VideoPhase,
    options?: AdvanceOptions,
  ): Promise<Video> {
    const id = video.id
    const timestamp = now()
    const row: Video = { ...video, phase: target, updated_at: timestamp }

    if (target === 'posted') {
      row.posted_at = timestamp
      // RATE SNAPSHOT. What the campaign pays right now is locked onto the
      // video, so a later rate change cannot rewrite what past work earned.
      //
      // A campaign with no confirmed rate leaves this null, which means
      // UNPRICED - not free, and not zero. The posting tap still goes through,
      // because a detail he can fill in later must never block work he can do
      // right now. Phase 7 keeps unpriced videos out of the DOCUMENTED figure,
      // counts them in amber, and backfills the snapshot onto exactly those
      // videos once the rate is confirmed.
      // A deal with no fixed pay per video (CPM, a share of ad spend or GMV)
      // has no rate to lock: null, like a rate not saved yet.
      row.rate_snapshot_cents = baseRateCents(campaign)
    }

    if (video.phase === 'posted' && target !== 'posted') {
      // Undoing a post. The snapshot is cleared so that re-posting takes a
      // fresh one; leaving a stale rate attached would silently price the next
      // post at an old number.
      row.posted_at = null
      row.rate_snapshot_cents = null
    }

    assertRow('videos', row)
    await tx.table('videos').put(row)

    // Append-only, in every direction. An undo is a new event recording the
    // move back, never the deletion of the event it reverses - the log is what
    // MEASURED timings are derived from, and it has to show what happened.
    const event: Omit<PhaseEvent, 'id'> = {
      user_id: this.userId,
      video_id: id,
      from_phase: video.phase,
      to_phase: target,
      session: options?.session ?? null,
      work_session_id: options?.workSessionId ?? null,
      occurred_at: timestamp,
      duration_seconds: options?.durationSeconds ?? null,
      // Minted here, before the row lands, so the same key travels with every
      // retry of the push that eventually carries it.
      client_id: newId(),
    }
    const eventId = await tx.table('phase_events').add(event)
    // Same order as createVideo: the row, then the history that explains it.
    this.enqueue(tx, 'videos', id, 'update', row)
    this.enqueue(tx, 'phase_events', String(eventId), 'insert', {
      ...event,
      id: eventId as number,
    })
    return row
  }

  // --- Video posts -------------------------------------------------------

  async addVideoPost(post: NewVideoPost): Promise<VideoPost> {
    const row: VideoPost = {
      id: post.id ?? newId(),
      user_id: this.userId,
      video_id: post.video_id,
      account_id: post.account_id ?? null,
      platform: post.platform,
      url: post.url,
      posted_at: post.posted_at ?? now(),
      view_count: post.view_count,
      view_count_entered_at: post.view_count_entered_at,
      updated_at: post.updated_at ?? now(),
    }
    assertRow('video_posts', row)

    await this.tx(
      [
        this.db.video_posts,
        this.db.videos,
        this.db.campaigns,
        this.db.campaign_accounts,
        this.db.earnings_events,
        this.db._outbox,
      ],
      async (tx) => {
        await this.requireRow(tx, 'videos', row.video_id)
        await tx.table('video_posts').add(row)
        this.enqueue(tx, 'video_posts', row.id, 'insert', row)
        // The money lands in the same transaction as the tick that earned it.
        await this.recordCheckoff(tx, row)
      },
    )
    return row
  }

  async removeVideoPost(videoId: string, accountId: string, options?: { correction?: boolean }): Promise<void> {
    await this.tx([this.db.video_posts, this.db.earnings_events, this.db._outbox], async (tx) => {
      const rows = (await tx
        .table('video_posts')
        .where('video_id')
        .equals(videoId)
        .toArray()) as VideoPost[]

      for (const row of rows.filter((r) => r.account_id === accountId)) {
        await tx.table('video_posts').delete(row.id)
        // The payload is the row as it stood, so a stuck entry can say what it
        // was going to remove rather than only naming an id.
        this.enqueue(tx, 'video_posts', row.id, 'delete', row)
      }
      // Taken back as a new row, never by editing the old one.
      await this.recordReversal(tx, videoId, accountId, options?.correction ?? false)
    })
  }

  // --- Earnings history -----------------------------------------------------

  async listEarningsEvents(filter?: {
    since?: string
    campaignId?: string
  }): Promise<EarningsEvent[]> {
    let rows = filter?.campaignId
      ? await this.db.earnings_events.where('campaign_id').equals(filter.campaignId).toArray()
      : await this.db.earnings_events.toArray()
    if (filter?.since) rows = rows.filter((e) => e.earned_on >= (filter.since as string))
    return rows.sort((a, b) => a.occurred_at.localeCompare(b.occurred_at) || a.id.localeCompare(b.id))
  }

  /** Appends what ticking this post paid, if it paid anything.
   *
   *  `ticked` is how many of the video's other paying posts came before this
   *  one. Counted from the posts rather than from earlier events, because a
   *  share that rounds to zero writes no event and must still count as a
   *  platform already ticked. Left unset, it is every other post of the video:
   *  right for a live tick, where this post is by definition the newest. */
  private async recordCheckoff(
    tx: Transaction,
    post: VideoPost,
    options?: { eventId?: string; ticked?: number },
  ): Promise<boolean> {
    if (post.account_id === null) return false
    const earnedOn = localToday(new Date(post.posted_at))
    if (earnedOn < EARNINGS_HISTORY_START) return false

    const video = (await tx.table('videos').get(post.video_id)) as Video | undefined
    if (!video) return false
    const campaign = (await tx.table('campaigns').get(video.campaign_id)) as Campaign | undefined
    if (!campaign) return false
    const accounts = (await tx
      .table('campaign_accounts')
      .where('campaign_id')
      .equals(campaign.id)
      .toArray()) as CampaignAccount[]
    const account = accounts.find((a) => a.id === post.account_id)
    if (!account) return false

    const events = (await tx
      .table('earnings_events')
      .where('video_id')
      .equals(post.video_id)
      .toArray()) as EarningsEvent[]
    if (liveCheckoffs(events).some((e) => e.account_id === account.id)) return false

    let ticked = options?.ticked
    if (ticked === undefined) {
      const others = (await tx.table('video_posts').where('video_id').equals(post.video_id).toArray()) as VideoPost[]
      const byId = new Map(accounts.map((a) => [a.id, a]))
      ticked = others.filter(
        (o) => o.id !== post.id && o.account_id !== null && !byId.get(o.account_id)?.bonus_only,
      ).length
    }

    let amount = tickAmountCents(campaign, accounts, account, ticked)
    // One deliverable is worth the campaign's rate once, however its platforms
    // share it. The share is worked out from the accounts he can post from
    // NOW, and that roster moves: TikTok ticked alone paid the whole $35,
    // then Instagram finished warming up and ticking it paid another $17.50 -
    // $52.50 for a $35 video, kept forever by the append-only history. So a
    // tick never pays more than what is left of the rate after the video's
    // live checkoffs. Platforms paid separately have no shared rate to cap.
    const rate = baseRateCents(campaign)
    if (amount !== null && !paysPerPlatform(campaign, accounts) && rate !== null) {
      const paid = liveCheckoffs(events).reduce((sum, e) => sum + e.amount_cents, 0)
      amount = Math.min(amount, Math.max(0, rate - paid))
    }
    // No rate, or a bonus-only account, or a share that rounds to nothing:
    // there is no money to record, and a zero row would only be noise.
    if (amount === null || amount === 0) return false

    const event: EarningsEvent = {
      id: options?.eventId ?? newId(),
      user_id: this.userId,
      campaign_id: campaign.id,
      video_id: post.video_id,
      account_id: account.id,
      platform: post.platform,
      amount_cents: amount,
      source: 'checkoff',
      earned_on: earnedOn,
      reverses_id: null,
      occurred_at: now(),
    }
    assertRow('earnings_events', event)
    await tx.table('earnings_events').add(event)
    this.enqueue(tx, 'earnings_events', event.id, 'insert', event)
    return true
  }

  /** Appends the opposite of every live checkoff this account has on the
   *  video. Dated today, not on the day it undoes: a past day's total must
   *  not move because of something done today. A `correction` of the app's
   *  own mistake is dated on the day it undoes instead: that day's total was
   *  wrong, and today's has nothing to do with it. */
  private async recordReversal(tx: Transaction, videoId: string, accountId: string, correction: boolean): Promise<void> {
    const events = (await tx
      .table('earnings_events')
      .where('video_id')
      .equals(videoId)
      .toArray()) as EarningsEvent[]

    for (const original of liveCheckoffs(events).filter((e) => e.account_id === accountId)) {
      const reversal: EarningsEvent = {
        id: newId(),
        user_id: this.userId,
        campaign_id: original.campaign_id,
        video_id: original.video_id,
        account_id: original.account_id,
        platform: original.platform,
        amount_cents: -original.amount_cents,
        source: 'reversal',
        earned_on: correction ? original.earned_on : localToday(),
        reverses_id: original.id,
        occurred_at: now(),
      }
      assertRow('earnings_events', reversal)
      await tx.table('earnings_events').add(reversal)
      this.enqueue(tx, 'earnings_events', reversal.id, 'insert', reversal)
    }
  }

  async redateReversal(reversalId: string): Promise<boolean> {
    // Worked out before the transaction: IndexedDB commits a transaction
    // that waits on anything else.
    const [backId, offId] = await Promise.all([derivedId(reversalId, 'back'), derivedId(reversalId, 'off')])
    return this.tx([this.db.earnings_events, this.db._outbox], async (tx) => {
      const events = tx.table('earnings_events')
      const reversal = (await events.get(reversalId)) as EarningsEvent | undefined
      if (!reversal || reversal.source !== 'reversal' || reversal.reverses_id === null) return false
      const original = (await events.get(reversal.reverses_id)) as EarningsEvent | undefined
      if (!original || original.earned_on === reversal.earned_on) return false
      // The second half of a pair written here: never moved again.
      if (original.occurred_at === reversal.occurred_at) return false
      if (await events.get(backId)) return false
      const base = {
        user_id: this.userId,
        campaign_id: reversal.campaign_id,
        video_id: reversal.video_id,
        account_id: reversal.account_id,
        platform: reversal.platform,
        occurred_at: now(),
      }
      // The money back on the reversal's day, then off the checkoff's -
      // itself a checkoff and its reversal, so neither counts as a live tick.
      const back: EarningsEvent = { ...base, id: backId, amount_cents: -reversal.amount_cents, source: 'checkoff', earned_on: reversal.earned_on, reverses_id: null }
      const off: EarningsEvent = { ...base, id: offId, amount_cents: reversal.amount_cents, source: 'reversal', earned_on: original.earned_on, reverses_id: backId }
      for (const row of [back, off]) {
        assertRow('earnings_events', row)
        await events.add(row)
        this.enqueue(tx, 'earnings_events', row.id, 'insert', row)
      }
      return true
    })
  }

  async backfillEarningsHistory(): Promise<number> {
    return this.tx(
      [
        this.db.video_posts,
        this.db.videos,
        this.db.campaigns,
        this.db.campaign_accounts,
        this.db.earnings_events,
        this.db._outbox,
      ],
      async (tx) => {
        const posts = (await tx.table('video_posts').toArray()) as VideoPost[]
        const accounts = (await tx.table('campaign_accounts').toArray()) as CampaignAccount[]
        const bonusOnly = new Set(accounts.filter((a) => a.bonus_only).map((a) => a.id))

        // Oldest first, so each tick of a shared-rate deliverable sees the
        // ones before it.
        const ordered = posts
          .filter((p) => localToday(new Date(p.posted_at)) >= EARNINGS_HISTORY_START)
          .sort((a, b) => a.posted_at.localeCompare(b.posted_at) || a.id.localeCompare(b.id))

        let written = 0
        const seen = new Map<string, number>()
        for (const post of ordered) {
          const ticked = seen.get(post.video_id) ?? 0
          if (post.account_id !== null && !bonusOnly.has(post.account_id)) {
            seen.set(post.video_id, ticked + 1)
          }
          // The post's own id, so a second device that backfills the same post
          // writes the same row rather than a second payment for it.
          if (await tx.table('earnings_events').get(post.id)) continue
          if (await this.recordCheckoff(tx, post, { eventId: post.id, ticked })) written++
        }
        return written
      },
    )
  }

  // --- Payouts ---------------------------------------------------------------

  async listCampaignPayouts(campaignId?: string): Promise<CampaignPayout[]> {
    const rows = campaignId
      ? await this.db.campaign_payouts.where('campaign_id').equals(campaignId).toArray()
      : await this.db.campaign_payouts.toArray()
    return rows.sort((a, b) => b.due_date.localeCompare(a.due_date))
  }

  async markPayoutPaid(
    campaignId: string,
    dueDate: string,
    receivedCents: number | null = null,
  ): Promise<CampaignPayout> {
    return this.tx([this.db.campaign_payouts, this.db.campaigns, this.db._outbox], async (tx) => {
      await this.requireRow(tx, 'campaigns', campaignId)
      const existing = (await tx
        .table('campaign_payouts')
        .where('[campaign_id+due_date]')
        .equals([campaignId, dueDate])
        .first()) as CampaignPayout | undefined

      const timestamp = now()
      const row: CampaignPayout = {
        id: existing?.id ?? newId(),
        user_id: this.userId,
        campaign_id: campaignId,
        due_date: dueDate,
        paid_at: existing?.paid_at ?? timestamp,
        received_cents: receivedCents,
        updated_at: timestamp,
      }
      assertRow('campaign_payouts', row)
      await tx.table('campaign_payouts').put(row)
      this.enqueue(tx, 'campaign_payouts', row.id, existing ? 'update' : 'insert', row)
      return row
    })
  }

  async unmarkPayoutPaid(campaignId: string, dueDate: string): Promise<void> {
    await this.tx([this.db.campaign_payouts, this.db._outbox], async (tx) => {
      const existing = (await tx
        .table('campaign_payouts')
        .where('[campaign_id+due_date]')
        .equals([campaignId, dueDate])
        .first()) as CampaignPayout | undefined
      if (!existing) return
      await tx.table('campaign_payouts').delete(existing.id)
      this.enqueue(tx, 'campaign_payouts', existing.id, 'delete', existing)
    })
  }

  async listPlanBlocks(): Promise<PlanBlock[]> {
    // The week is only ever replaced whole, and every block of one save
    // carries the same updated_at. A pull never removes rows another device
    // deleted, so a device that pulls a newer week still holds the blocks of
    // the old one: only the latest save is the week. Compared as instants -
    // rows pulled from the server spell the same moment differently.
    const rows = await this.db.plan_blocks.toArray()
    const at = (row: PlanBlock) => Date.parse(row.updated_at)
    const latest = Math.max(...rows.map(at))
    return rows
      .filter((row) => at(row) === latest)
      .sort((a, b) => a.weekday - b.weekday || a.start_minute - b.start_minute)
  }

  async replacePlanBlocks(blocks: NewPlanBlock[]): Promise<PlanBlock[]> {
    const timestamp = now()
    const rows: PlanBlock[] = blocks.map((b) => ({
      id: b.id ?? newId(),
      user_id: this.userId,
      kind: b.kind,
      weekday: b.weekday,
      start_minute: b.start_minute,
      duration_minutes: b.duration_minutes,
      updated_at: b.updated_at ?? timestamp,
    }))
    rows.forEach((row) => assertRow('plan_blocks', row))
    await this.tx([this.db.plan_blocks, this.db._outbox], async (tx) => {
      const old = (await tx.table('plan_blocks').toArray()) as PlanBlock[]
      for (const row of old) {
        await tx.table('plan_blocks').delete(row.id)
        this.enqueue(tx, 'plan_blocks', row.id, 'delete', row)
      }
      for (const row of rows) {
        await tx.table('plan_blocks').add(row)
        this.enqueue(tx, 'plan_blocks', row.id, 'insert', row)
      }
    })
    return this.listPlanBlocks()
  }

  // --- Trybe videos ------------------------------------------------------

  async logTrybeVideo(at: Date = new Date()): Promise<TrybeVideo> {
    const row: TrybeVideo = {
      id: newId(),
      user_id: this.userId,
      made_at: at.toISOString(),
      // When the row was written, not when the video was: the pull cursor.
      updated_at: now(),
    }
    assertRow('trybe_videos', row)
    await this.tx([this.db.trybe_videos, this.db._outbox], async (tx) => {
      await tx.table('trybe_videos').add(row)
      this.enqueue(tx, 'trybe_videos', row.id, 'insert', row)
    })
    return row
  }

  async undoTrybeVideo(id: string): Promise<void> {
    await this.tx([this.db.trybe_videos, this.db._outbox], async (tx) => {
      const existing = (await tx.table('trybe_videos').get(id)) as TrybeVideo | undefined
      if (!existing) return
      await tx.table('trybe_videos').delete(id)
      this.enqueue(tx, 'trybe_videos', id, 'delete', existing)
    })
  }

  async listTrybeVideos(options: { from?: string; to?: string } = {}): Promise<TrybeVideo[]> {
    // Compared as instants, not strings: a row pulled from the server spells
    // its timestamp "+00:00" with microseconds, one written here "Z" with
    // milliseconds, and the two do not sort together as text.
    const from = options.from === undefined ? -Infinity : Date.parse(options.from)
    const to = options.to === undefined ? Infinity : Date.parse(options.to)
    if (Number.isNaN(from) || Number.isNaN(to)) throw new DataError('listTrybeVideos: from and to must be ISO timestamps')
    const rows = (await this.db.trybe_videos.toArray())
      .map((row) => ({ row, at: Date.parse(row.made_at) }))
      .filter(({ at }) => at >= from && at < to)
    return rows.sort((a, b) => a.at - b.at || a.row.id.localeCompare(b.row.id)).map(({ row }) => row)
  }

  // --- Batches ------------------------------------------------------------

  async startBatch(input: {
    first_day: string
    last_day: string
    plan: readonly { campaign_id: string; videos: number }[]
  }): Promise<Batch> {
    const stamp = now()
    const batch: Batch = {
      id: newId(),
      user_id: this.userId,
      first_day: input.first_day,
      last_day: input.last_day,
      ended_at: null,
      created_at: stamp,
      updated_at: stamp,
    }
    assertRow('batches', batch)
    // One millisecond apart, so the rows keep the order he saw them in when
    // he started - nothing reorders mid-week (batchRows).
    const start = Date.parse(stamp)
    const marks: BatchMark[] = input.plan.map((row, i) => ({
      id: newId(),
      user_id: this.userId,
      batch_id: batch.id,
      campaign_id: row.campaign_id,
      stage: 'planned',
      videos: row.videos,
      undoes: null,
      made_at: new Date(start + i).toISOString(),
      updated_at: stamp,
    }))
    for (const mark of marks) {
      if (mark.videos < 0) throw new DataError(`startBatch: a campaign cannot start with ${mark.videos} videos`)
      assertRow('batch_marks', mark)
    }

    await this.tx([this.db.batches, this.db.batch_marks, this.db.campaigns, this.db._outbox], async (tx) => {
      for (const mark of marks) {
        if (!(await tx.table('campaigns').get(mark.campaign_id))) throw new DataError(`startBatch: no campaign ${mark.campaign_id}`)
      }
      // One batch at a time: the one still open ends here.
      const open = openBatch((await tx.table('batches').toArray()) as Batch[], localToday())
      if (open) {
        const ended: Batch = { ...open, ended_at: stamp, updated_at: stamp }
        await tx.table('batches').put(ended)
        this.enqueue(tx, 'batches', ended.id, 'update', ended)
      }
      await tx.table('batches').add(batch)
      this.enqueue(tx, 'batches', batch.id, 'insert', batch)
      for (const mark of marks) {
        await tx.table('batch_marks').add(mark)
        this.enqueue(tx, 'batch_marks', mark.id, 'insert', mark)
      }
    })
    return batch
  }

  async markBatch(input: { batch_id: string; campaign_id: string; stage: BatchStage; videos: number }): Promise<BatchMark> {
    const stamp = now()
    const mark: BatchMark = {
      id: newId(),
      user_id: this.userId,
      batch_id: input.batch_id,
      campaign_id: input.campaign_id,
      stage: input.stage,
      videos: input.videos,
      undoes: null,
      made_at: stamp,
      updated_at: stamp,
    }
    assertRow('batch_marks', mark)
    return this.tx([this.db.batches, this.db.batch_marks, this.db._outbox], async (tx) => {
      const batch = (await tx.table('batches').get(input.batch_id)) as Batch | undefined
      if (!batch) throw new DataError(`markBatch: no batch ${input.batch_id}`)
      if (batch.ended_at !== null) throw new DataError('markBatch: this batch has ended')
      const marks = (await tx.table('batch_marks').where('batch_id').equals(input.batch_id).toArray()) as BatchMark[]
      const tally = tallyOf(marks, input.campaign_id)
      const after = { ...tally, [input.stage]: tally[input.stage] + input.videos }
      if (after.planned < after.filmed) {
        throw new DataError(
          input.stage === 'planned'
            ? `markBatch: ${after.filmed} are already filmed, so it cannot go down to ${after.planned}`
            : `markBatch: only ${tally.planned - tally.filmed} left to film`,
        )
      }
      if (after.filmed < after.edited) throw new DataError(`markBatch: only ${tally.filmed - tally.edited} filmed and not edited`)
      const row = { ...mark, made_at: nextMadeAt(marks, stamp) }
      await tx.table('batch_marks').add(row)
      this.enqueue(tx, 'batch_marks', row.id, 'insert', row)
      return row
    })
  }

  async undoBatchPress(batchId: string): Promise<BatchMark | null> {
    return this.tx([this.db.batches, this.db.batch_marks, this.db._outbox], async (tx) => {
      const batch = (await tx.table('batches').get(batchId)) as Batch | undefined
      if (!batch || batch.ended_at !== null) return null
      const marks = (await tx.table('batch_marks').where('batch_id').equals(batchId).toArray()) as BatchMark[]
      const press = lastPress(marks)
      if (!press) return null
      const tally = tallyOf(marks, press.campaign_id)
      if (press.stage === 'filmed' && tally.filmed - press.videos < tally.edited) {
        throw new DataError('undoBatchPress: those videos are already edited')
      }
      const stamp = now()
      const undo: BatchMark = {
        id: newId(),
        user_id: this.userId,
        batch_id: batchId,
        campaign_id: press.campaign_id,
        stage: press.stage,
        videos: -press.videos,
        undoes: press.id,
        made_at: nextMadeAt(marks, stamp),
        updated_at: stamp,
      }
      assertRow('batch_marks', undo)
      await tx.table('batch_marks').add(undo)
      this.enqueue(tx, 'batch_marks', undo.id, 'insert', undo)
      return undo
    })
  }

  async endBatch(batchId: string): Promise<Batch> {
    return this.tx([this.db.batches, this.db._outbox], async (tx) => {
      const batch = (await tx.table('batches').get(batchId)) as Batch | undefined
      if (!batch) throw new DataError(`endBatch: no batch ${batchId}`)
      if (batch.ended_at !== null) return batch
      const stamp = now()
      const ended: Batch = { ...batch, ended_at: stamp, updated_at: stamp }
      assertRow('batches', ended)
      await tx.table('batches').put(ended)
      this.enqueue(tx, 'batches', ended.id, 'update', ended)
      return ended
    })
  }

  async listBatches(): Promise<Batch[]> {
    return this.db.batches.toArray()
  }

  async listBatchMarks(batchId: string): Promise<BatchMark[]> {
    const rows = await this.db.batch_marks.where('batch_id').equals(batchId).toArray()
    return rows.sort((a, b) => Date.parse(a.made_at) - Date.parse(b.made_at) || a.id.localeCompare(b.id))
  }

  // --- Bottlenecks ----------------------------------------------------------

  async listBottlenecks(): Promise<Bottleneck[]> {
    const rows = await this.db.bottlenecks.toArray()
    return rows.sort((a, b) => Date.parse(a.created_at) - Date.parse(b.created_at) || a.id.localeCompare(b.id))
  }

  async addBottleneck(body: string): Promise<Bottleneck> {
    const stamp = now()
    const draft: Bottleneck = {
      id: newId(),
      user_id: this.userId,
      body: body.trim(),
      created_at: stamp,
      solved_at: null,
      updated_at: stamp,
    }
    assertRow('bottlenecks', draft)
    return this.tx([this.db.bottlenecks, this.db._outbox], async (tx) => {
      // Listed in the order he logged them: a millisecond after the latest
      // one if two land in the same millisecond.
      const latest = ((await tx.table('bottlenecks').toArray()) as Bottleneck[]).reduce(
        (max, b) => Math.max(max, Date.parse(b.created_at)),
        -Infinity,
      )
      const row = Date.parse(stamp) > latest ? draft : { ...draft, created_at: new Date(latest + 1).toISOString() }
      await tx.table('bottlenecks').add(row)
      this.enqueue(tx, 'bottlenecks', row.id, 'insert', row)
      return row
    })
  }

  async setBottleneckSolved(id: string, solved: boolean): Promise<Bottleneck> {
    return this.tx([this.db.bottlenecks, this.db._outbox], async (tx) => {
      const existing = (await tx.table('bottlenecks').get(id)) as Bottleneck | undefined
      if (!existing) throw new DataError(`setBottleneckSolved: no bottleneck ${id}`)
      const stamp = now()
      const row: Bottleneck = { ...existing, solved_at: solved ? stamp : null, updated_at: stamp }
      assertRow('bottlenecks', row)
      await tx.table('bottlenecks').put(row)
      this.enqueue(tx, 'bottlenecks', row.id, 'update', row)
      return row
    })
  }

  // --- Warm-up checklist ---------------------------------------------------

  async listWarmupMarks(): Promise<WarmupMark[]> {
    const rows = await this.db.warmup_marks.toArray()
    return rows.sort((a, b) => Date.parse(a.made_at) - Date.parse(b.made_at) || a.id.localeCompare(b.id))
  }

  async markWarmupStep(input: { account_id: string; step: WarmupMarkKey; done: boolean }): Promise<WarmupMark> {
    const stamp = now()
    const draft: WarmupMark = {
      id: newId(),
      user_id: this.userId,
      account_id: input.account_id,
      step: input.step,
      done: input.done,
      made_at: stamp,
      updated_at: stamp,
    }
    assertRow('warmup_marks', draft)
    return this.tx([this.db.warmup_marks, this.db.campaign_accounts, this.db._outbox], async (tx) => {
      await this.requireRow(tx, 'campaign_accounts', input.account_id)
      // The latest mark for a step is its state, so a tick and its un-tick in
      // the same millisecond still have to land in the order he tapped them.
      const marks = (await tx.table('warmup_marks').where('account_id').equals(input.account_id).toArray()) as WarmupMark[]
      const row = { ...draft, made_at: nextMadeAt(marks, stamp) }
      await tx.table('warmup_marks').add(row)
      this.enqueue(tx, 'warmup_marks', row.id, 'insert', row)
      return row
    })
  }

  // --- His calendar --------------------------------------------------------

  async listCalendarEvents(): Promise<CalendarEvent[]> {
    const rows = await this.db.calendar_events.toArray()
    return rows
      .filter((row) => row.removed_at === null)
      .sort((a, b) => a.start_minute - b.start_minute || a.id.localeCompare(b.id))
  }

  async saveCalendarEvent(input: CalendarEventInput): Promise<CalendarEvent> {
    return this.tx([this.db.calendar_events, this.db._outbox], async (tx) => {
      const existing = input.id ? ((await tx.table('calendar_events').get(input.id)) as CalendarEvent | undefined) : undefined
      if (input.id && !existing) throw new DataError(`saveCalendarEvent: no event ${input.id}`)
      const stamp = now()
      const row: CalendarEvent = {
        id: existing?.id ?? newId(),
        user_id: this.userId,
        title: input.title.trim(),
        color: input.color.toLowerCase(),
        weekdays: input.weekdays,
        on_date: input.on_date,
        start_minute: input.start_minute,
        duration_minutes: input.duration_minutes,
        created_at: existing?.created_at ?? stamp,
        removed_at: null,
        updated_at: stamp,
      }
      assertRow('calendar_events', row)
      await tx.table('calendar_events').put(row)
      this.enqueue(tx, 'calendar_events', row.id, existing ? 'update' : 'insert', row)
      return row
    })
  }

  async removeCalendarEvent(id: string): Promise<void> {
    await this.tx([this.db.calendar_events, this.db._outbox], async (tx) => {
      const existing = (await tx.table('calendar_events').get(id)) as CalendarEvent | undefined
      if (!existing || existing.removed_at !== null) return
      const stamp = now()
      const row: CalendarEvent = { ...existing, removed_at: stamp, updated_at: stamp }
      await tx.table('calendar_events').put(row)
      this.enqueue(tx, 'calendar_events', id, 'update', row)
    })
  }

  async listCalendarChoices(): Promise<CalendarChoice[]> {
    const rows = await this.db.calendar_choices.toArray()
    return rows.sort((a, b) => Date.parse(a.made_at) - Date.parse(b.made_at) || a.id.localeCompare(b.id))
  }

  async chooseCalendar(choices: Readonly<Record<string, string | null>>): Promise<void> {
    const stamp = now()
    await this.tx([this.db.calendar_choices, this.db._outbox], async (tx) => {
      // The latest row for a name is the choice, so two saves in the same
      // millisecond still have to land in the order he made them.
      const madeAt = nextMadeAt((await tx.table('calendar_choices').toArray()) as CalendarChoice[], stamp)
      for (const [name, value] of Object.entries(choices)) {
        const row: CalendarChoice = { id: newId(), user_id: this.userId, name, value, made_at: madeAt, updated_at: stamp }
        assertRow('calendar_choices', row)
        await tx.table('calendar_choices').add(row)
        this.enqueue(tx, 'calendar_choices', row.id, 'insert', row)
      }
    })
  }

  // --- Ideate notes ------------------------------------------------------

  async listIdeateNotes(options: { campaignId?: string; weekStart?: string } = {}): Promise<IdeateNote[]> {
    const { campaignId, weekStart } = options
    const rows =
      campaignId !== undefined && weekStart !== undefined
        ? await this.db.ideate_notes.where('[campaign_id+week_start]').equals([campaignId, weekStart]).toArray()
        : campaignId !== undefined
          ? await this.db.ideate_notes.where('campaign_id').equals(campaignId).toArray()
          : weekStart !== undefined
            ? await this.db.ideate_notes.where('week_start').equals(weekStart).toArray()
            : await this.db.ideate_notes.toArray()
    return rows.sort(
      (a, b) =>
        a.week_start.localeCompare(b.week_start) ||
        Date.parse(a.created_at) - Date.parse(b.created_at) ||
        a.id.localeCompare(b.id),
    )
  }

  async saveIdeateNote(note: {
    id?: string
    campaign_id: string
    account_id: string | null
    week_start: string
    body: string
  }): Promise<IdeateNote> {
    const timestamp = now()
    return this.tx([this.db.ideate_notes, this.db.campaigns, this.db.campaign_accounts, this.db._outbox], async (tx) => {
      await this.requireRow(tx, 'campaigns', note.campaign_id)
      if (note.account_id !== null) {
        const account = (await this.requireRow(tx, 'campaign_accounts', note.account_id)) as CampaignAccount
        // The SQL has two separate foreign keys and cannot say this; a note
        // filed under one campaign about another campaign's account would
        // show on neither properly.
        if (account.campaign_id !== note.campaign_id) {
          throw new DataError(`campaign_accounts ${note.account_id} is not an account of campaign ${note.campaign_id}`)
        }
      }

      const existing =
        note.id === undefined ? undefined : ((await tx.table('ideate_notes').get(note.id)) as IdeateNote | undefined)
      const row: IdeateNote = {
        id: existing?.id ?? note.id ?? newId(),
        user_id: existing?.user_id ?? this.userId,
        campaign_id: note.campaign_id,
        account_id: note.account_id,
        week_start: note.week_start,
        body: note.body,
        created_at: existing?.created_at ?? timestamp,
        updated_at: timestamp,
      }
      assertRow('ideate_notes', row)
      await tx.table('ideate_notes').put(row)
      this.enqueue(tx, 'ideate_notes', row.id, existing ? 'update' : 'insert', row)
      return row
    })
  }

  async deleteIdeateNote(id: string): Promise<void> {
    await this.tx([this.db.ideate_notes, this.db._outbox], async (tx) => {
      const existing = (await tx.table('ideate_notes').get(id)) as IdeateNote | undefined
      if (!existing) return
      await tx.table('ideate_notes').delete(id)
      this.enqueue(tx, 'ideate_notes', id, 'delete', existing)
    })
  }

  // --- Coach notes -------------------------------------------------------
  //
  // Read only. The server writes them and the pull brings them down
  // (applyRemoteRow); there is no write intent, and enqueue refuses the table.

  async listCoachNotes(options: { campaignId?: string } = {}): Promise<CoachNote[]> {
    const rows =
      options.campaignId !== undefined
        ? await this.db.coach_notes.where('campaign_id').equals(options.campaignId).toArray()
        : await this.db.coach_notes.toArray()
    // Notes for whoever is signed in. Claiming leaves these rows alone, so a
    // device that changed accounts may still hold notes to the previous one.
    // Compared as instants: the server spells timestamps its own way.
    // A note the coach deleted arrives dated (deleted_at) - pulls never
    // remove rows - and is not shown.
    return rows
      .filter((row) => row.user_id === this.userId && !row.deleted_at)
      .sort((a, b) => Date.parse(b.created_at) - Date.parse(a.created_at) || b.id.localeCompare(a.id))
  }

  // --- Side income -------------------------------------------------------

  async listSideIncome(options: { on?: string } = {}): Promise<SideIncome[]> {
    const rows = options.on
      ? await this.db.side_income.where('earned_on').equals(options.on).toArray()
      : await this.db.side_income.toArray()
    return rows.sort((a, b) => a.created_at.localeCompare(b.created_at))
  }

  async addSideIncome(entry: NewSideIncome): Promise<SideIncome> {
    const timestamp = now()
    const row: SideIncome = {
      id: entry.id ?? newId(),
      user_id: this.userId,
      source: entry.source,
      amount_cents: entry.amount_cents,
      currency: entry.currency,
      earned_on: entry.earned_on,
      created_at: entry.created_at ?? timestamp,
      updated_at: entry.updated_at ?? timestamp,
    }
    assertRow('side_income', row)
    await this.tx([this.db.side_income, this.db._outbox], async (tx) => {
      await tx.table('side_income').add(row)
      this.enqueue(tx, 'side_income', row.id, 'insert', row)
    })
    return row
  }

  async deleteSideIncome(id: string): Promise<void> {
    await this.tx([this.db.side_income, this.db._outbox], async (tx) => {
      const existing = (await tx.table('side_income').get(id)) as SideIncome | undefined
      if (!existing) return
      await tx.table('side_income').delete(id)
      this.enqueue(tx, 'side_income', id, 'delete', existing)
    })
  }

  async listVideoPosts(videoId: string): Promise<VideoPost[]> {
    return this.db.video_posts.where('video_id').equals(videoId).toArray()
  }

  async listAllVideoPosts(): Promise<VideoPost[]> {
    return this.db.video_posts.toArray()
  }

  async setViewCount(videoPostId: string, viewCount: number): Promise<VideoPost> {
    return this.tx([this.db.video_posts, this.db._outbox], async (tx) => {
      const existing = (await this.requireRow(tx, 'video_posts', videoPostId)) as VideoPost
      const row: VideoPost = {
        ...existing,
        view_count: viewCount,
        // Stamped so a bonus can be judged against how stale the number is.
        view_count_entered_at: now(),
        updated_at: now(),
      }
      assertRow('video_posts', row)
      await tx.table('video_posts').put(row)
      this.enqueue(tx, 'video_posts', row.id, 'update', row)
      return row
    })
  }

  // --- History -----------------------------------------------------------

  async listPhaseEvents(filter?: { videoId?: string; since?: string }): Promise<PhaseEvent[]> {
    let rows: PhaseEvent[]
    if (filter?.videoId) {
      rows = await this.db.phase_events.where('video_id').equals(filter.videoId).toArray()
    } else if (filter?.since) {
      rows = await this.db.phase_events.where('occurred_at').aboveOrEqual(filter.since).toArray()
    } else {
      rows = await this.db.phase_events.toArray()
    }
    if (filter?.videoId && filter.since) {
      rows = rows.filter((e) => e.occurred_at >= filter.since!)
    }
    return rows.sort((a, b) => a.id - b.id)
  }

  // --- Warm-up -------------------------------------------------------------

  async listWarmupEvents(filter?: { campaignId?: string }): Promise<WarmupEvent[]> {
    const rows = filter?.campaignId
      ? await this.db.warmup_events.where('campaign_id').equals(filter.campaignId).toArray()
      : await this.db.warmup_events.toArray()
    return rows.sort((a, b) => a.id - b.id)
  }

  async recordWarmupEvent(accountId: string, minutes: number): Promise<WarmupEvent> {
    return this.tx(
      [this.db.warmup_events, this.db.campaign_accounts, this.db.campaigns, this.db._outbox],
      async (tx) => {
        const account = (await this.requireRow(
          tx,
          'campaign_accounts',
          accountId,
        )) as CampaignAccount

        // No `id` field: Dexie's ++id only auto-assigns when the key is absent,
        // not when it is present at any value - same as the phase_event insert
        // in createVideo above.
        const draft = {
          user_id: this.userId,
          // Resolved from the account so the two can never disagree.
          campaign_id: account.campaign_id,
          account_id: account.id,
          minutes,
          occurred_at: now(),
          // Client-minted so a retried push lands exactly once - see
          // phase_events.client_id for why.
          client_id: newId(),
        }
        const id = await tx.table('warmup_events').add(draft)
        const saved: WarmupEvent = { ...draft, id: id as number }
        this.enqueue(tx, 'warmup_events', String(saved.id), 'insert', saved)

        // Promote once he has done enough of them. Counted from the log rather
        // than incremented, so the status and its evidence cannot drift.
        const events = (await tx.table('warmup_events').toArray()) as WarmupEvent[]
        const status = statusAfterWarmup(account, warmupCompletions(account.id, events))
        if (status !== account.status) {
          const updated: CampaignAccount = { ...account, status, updated_at: now() }
          assertRow('campaign_accounts', updated)
          await tx.table('campaign_accounts').put(updated)
          this.enqueue(tx, 'campaign_accounts', updated.id, 'update', updated)
        }

        return saved
      },
    )
  }

  // --- Accounts ----------------------------------------------------------

  async listCampaignAccounts(campaignId?: string): Promise<CampaignAccount[]> {
    const rows = campaignId
      ? await this.db.campaign_accounts.where('campaign_id').equals(campaignId).toArray()
      : await this.db.campaign_accounts.toArray()
    return rows
      .filter((row) => row.is_active)
      .sort((a, b) => a.sort_order - b.sort_order || a.platform.localeCompare(b.platform))
  }

  async addCampaignAccount(account: NewCampaignAccount): Promise<CampaignAccount> {
    const timestamp = now()
    const row: CampaignAccount = {
      id: account.id ?? newId(),
      user_id: this.userId,
      campaign_id: account.campaign_id,
      platform: account.platform,
      handle: account.handle,
      email: account.email ?? null,
      password: account.password ?? null,
      posts_per_day: account.posts_per_day ?? 0,
      // New until he says otherwise: an account nobody has warmed up is not
      // one to post brand content from.
      status: account.status ?? 'new',
      is_active: account.is_active ?? true,
      bonus_only: account.bonus_only ?? false,
      pay_per_post_cents: account.pay_per_post_cents ?? null,
      sort_order: account.sort_order ?? 0,
      created_at: account.created_at ?? timestamp,
      updated_at: account.updated_at ?? timestamp,
    }
    assertRow('campaign_accounts', row)

    return this.tx([this.db.campaign_accounts, this.db.campaigns, this.db._outbox], async (tx) => {
      await this.requireRow(tx, 'campaigns', row.campaign_id)
      // The SQL's unique (campaign_id, platform). Dexie enforces it too, but
      // the message it throws is not one anybody could act on.
      const clash = (await tx
        .table('campaign_accounts')
        .where('[campaign_id+platform]')
        .equals([row.campaign_id, row.platform])
        .first()) as CampaignAccount | undefined
      if (clash?.is_active) throw new DataError(`This campaign already has a ${row.platform} account.`)

      if (clash) {
        // Removed earlier and added again. Removing only hid the row (posts
        // that went out from it still point at it), so the same row comes
        // back rather than a second one the unique key would refuse.
        const back: CampaignAccount = {
          ...clash,
          handle: account.handle ?? clash.handle,
          email: account.email ?? clash.email,
          password: account.password ?? clash.password,
          status: account.status ?? clash.status,
          sort_order: account.sort_order ?? clash.sort_order,
          is_active: true,
          updated_at: timestamp,
        }
        assertRow('campaign_accounts', back)
        await tx.table('campaign_accounts').put(back)
        this.enqueue(tx, 'campaign_accounts', back.id, 'update', back)
        return back
      }

      await tx.table('campaign_accounts').add(row)
      this.enqueue(tx, 'campaign_accounts', row.id, 'insert', row)
      return row
    })
  }

  async updateCampaignAccount(
    id: string,
    patch: Partial<Omit<CampaignAccount, 'id' | 'user_id' | 'campaign_id'>>,
  ): Promise<CampaignAccount> {
    return this.tx([this.db.campaign_accounts, this.db._outbox], async (tx) => {
      const existing = (await this.requireRow(tx, 'campaign_accounts', id)) as CampaignAccount
      const row: CampaignAccount = { ...existing, ...patch, updated_at: now() }
      assertRow('campaign_accounts', row)
      await tx.table('campaign_accounts').put(row)
      this.enqueue(tx, 'campaign_accounts', row.id, 'update', row)
      return row
    })
  }

  /** Soft delete. The row stays so that video_posts pointing at it still say
   *  which account they went out from - a hard delete would leave a posted
   *  video unable to answer where it was posted. */
  async deleteCampaignAccount(id: string): Promise<void> {
    await this.updateCampaignAccount(id, { is_active: false })
  }

  // --- Work sessions -----------------------------------------------------

  async listWorkSessions(filter?: {
    campaignId?: string
    openOnly?: boolean
  }): Promise<WorkSession[]> {
    let rows = filter?.campaignId
      ? await this.db.work_sessions.where('campaign_id').equals(filter.campaignId).toArray()
      : await this.db.work_sessions.toArray()

    if (filter?.openOnly) rows = rows.filter((row) => row.ended_at === null)
    return rows.sort((a, b) => b.started_at.localeCompare(a.started_at))
  }

  async startWorkSession(session: NewWorkSession): Promise<WorkSession> {
    const timestamp = now()
    const row: WorkSession = {
      id: session.id ?? newId(),
      user_id: this.userId,
      campaign_id: session.campaign_id,
      kind: session.kind,
      goal_videos: session.goal_videos,
      planned_minutes: session.planned_minutes,
      started_at: session.started_at ?? timestamp,
      ended_at: session.ended_at ?? null,
      created_at: session.created_at ?? timestamp,
      updated_at: session.updated_at ?? timestamp,
    }
    assertRow('work_sessions', row)

    await this.tx([this.db.work_sessions, this.db.campaigns, this.db._outbox], async (tx) => {
      await this.requireRow(tx, 'campaigns', row.campaign_id)
      await tx.table('work_sessions').add(row)
      this.enqueue(tx, 'work_sessions', row.id, 'insert', row)
    })
    return row
  }

  async endWorkSession(id: string): Promise<WorkSession> {
    return this.tx([this.db.work_sessions, this.db._outbox], async (tx) => {
      const existing = (await this.requireRow(tx, 'work_sessions', id)) as WorkSession
      // Already finished. A reopened tab must not extend an evening that ended.
      if (existing.ended_at !== null) return existing

      const row: WorkSession = { ...existing, ended_at: now(), updated_at: now() }
      assertRow('work_sessions', row)
      await tx.table('work_sessions').put(row)
      this.enqueue(tx, 'work_sessions', row.id, 'update', row)
      return row
    })
  }

  // --- Hooks -------------------------------------------------------------

  async listCampaignHooks(
    campaignId: string,
    filter?: { unusedOnly?: boolean },
  ): Promise<CampaignHook[]> {
    const rows = await this.db.campaign_hooks.where('campaign_id').equals(campaignId).toArray()
    const kept = filter?.unusedOnly ? rows.filter((row) => row.used_at === null) : rows
    return kept.sort((a, b) => a.created_at.localeCompare(b.created_at))
  }

  async addCampaignHook(hook: NewCampaignHook): Promise<CampaignHook> {
    const timestamp = now()
    const row: CampaignHook = {
      id: hook.id ?? newId(),
      user_id: this.userId,
      campaign_id: hook.campaign_id,
      angle_id: hook.angle_id,
      body: hook.body,
      outline: hook.outline,
      source: hook.source,
      model: hook.model,
      generated_at: hook.generated_at,
      used_at: hook.used_at,
      created_at: hook.created_at ?? timestamp,
      updated_at: hook.updated_at ?? timestamp,
    }
    // The check constraints carry the honesty rule here: a generated hook has
    // to name the model that wrote it, and one he typed cannot claim a model.
    assertRow('campaign_hooks', row)

    await this.tx([this.db.campaign_hooks, this.db.campaigns, this.db._outbox], async (tx) => {
      await this.requireRow(tx, 'campaigns', row.campaign_id)
      await tx.table('campaign_hooks').add(row)
      this.enqueue(tx, 'campaign_hooks', row.id, 'insert', row)
    })
    return row
  }

  /** Deletes a hook outright.
   *
   *  Hooks are the one thing on the brief page that is genuinely disposable:
   *  a line he did not like, or a generated batch he has finished with. There
   *  is no history to preserve - a hook is not an event, it is material - so
   *  this is a real delete rather than the soft delete accounts use. */
  async deleteCampaignHook(id: string): Promise<void> {
    await this.tx([this.db.campaign_hooks, this.db._outbox], async (tx) => {
      const existing = (await tx.table('campaign_hooks').get(id)) as CampaignHook | undefined
      if (!existing) return
      await tx.table('campaign_hooks').delete(id)
      this.enqueue(tx, 'campaign_hooks', id, 'delete', existing)
    })
  }

  async setHookUsed(id: string, used: boolean): Promise<CampaignHook> {
    return this.tx([this.db.campaign_hooks, this.db._outbox], async (tx) => {
      const existing = (await this.requireRow(tx, 'campaign_hooks', id)) as CampaignHook
      const row: CampaignHook = {
        ...existing,
        used_at: used ? (existing.used_at ?? now()) : null,
        updated_at: now(),
      }
      assertRow('campaign_hooks', row)
      await tx.table('campaign_hooks').put(row)
      this.enqueue(tx, 'campaign_hooks', row.id, 'update', row)
      return row
    })
  }

  // --- Money -------------------------------------------------------------

  async listBonusTiers(campaignId: string): Promise<BonusTier[]> {
    const rows = await this.db.bonus_tiers.where('campaign_id').equals(campaignId).toArray()
    return rows.sort((a, b) => a.threshold_views - b.threshold_views)
  }

  async addBonusTier(tier: NewBonusTier): Promise<BonusTier> {
    const row: BonusTier = {
      id: tier.id ?? newId(),
      user_id: this.userId,
      campaign_id: tier.campaign_id,
      label: tier.label,
      threshold_views: tier.threshold_views,
      payout_cents: tier.payout_cents,
      view_window_days: tier.view_window_days,
      updated_at: now(),
    }
    assertRow('bonus_tiers', row)

    await this.tx([this.db.bonus_tiers,
      this.db.campaigns,
      this.db._outbox], async (tx) => {
        await this.requireRow(tx, 'campaigns', row.campaign_id)
        await tx.table('bonus_tiers').add(row)
        this.enqueue(tx, 'bonus_tiers', row.id, 'insert', row)
      })
    return row
  }

  async listBonusClaims(filter?: { videoId?: string }): Promise<BonusClaim[]> {
    if (filter?.videoId) {
      return this.db.bonus_claims.where('video_id').equals(filter.videoId).toArray()
    }
    return this.db.bonus_claims.toArray()
  }

  /** Upsert the claim row for (video, tier), creating it at probability 0 if
   *  it does not exist yet. */
  private async claimFor(
    tx: Transaction,
    videoId: string,
    bonusTierId: string,
  ): Promise<BonusClaim> {
    const existing = (await tx
      .table('bonus_claims')
      .where('[video_id+bonus_tier_id]')
      .equals([videoId, bonusTierId])
      .first()) as BonusClaim | undefined
    if (existing) return existing

    return {
      id: newId(),
      user_id: this.userId,
      video_id: videoId,
      bonus_tier_id: bonusTierId,
      // Defaults to zero so the EXPECTED column reads $0 until he judges it.
      probability: 0,
      received_cents: null,
      received_at: null,
      updated_at: now(),
    }
  }

  async setBonusProbability(
    videoId: string,
    bonusTierId: string,
    probability: number,
  ): Promise<BonusClaim> {
    return this.tx([this.db.bonus_claims,
      this.db.videos,
      this.db.bonus_tiers,
      this.db._outbox], async (tx) => {
        await this.requireRow(tx, 'videos', videoId)
        await this.requireRow(tx, 'bonus_tiers', bonusTierId)
        const existing = await this.claimFor(tx, videoId, bonusTierId)
        const row: BonusClaim = { ...existing, probability, updated_at: now() }
        assertRow('bonus_claims', row)
        await tx.table('bonus_claims').put(row)
        this.enqueue(tx, 'bonus_claims', row.id, 'update', row)
        return row
      })
  }

  async recordBonusReceived(
    videoId: string,
    bonusTierId: string,
    receivedCents: number,
    receivedAt: string,
  ): Promise<BonusClaim> {
    return this.tx([this.db.bonus_claims,
      this.db.videos,
      this.db.bonus_tiers,
      this.db._outbox], async (tx) => {
        await this.requireRow(tx, 'videos', videoId)
        await this.requireRow(tx, 'bonus_tiers', bonusTierId)
        const existing = await this.claimFor(tx, videoId, bonusTierId)
        const row: BonusClaim = {
          ...existing,
          received_cents: receivedCents,
          received_at: receivedAt,
          updated_at: now(),
        }
        assertRow('bonus_claims', row)
        await tx.table('bonus_claims').put(row)
        this.enqueue(tx, 'bonus_claims', row.id, 'update', row)
        return row
      })
  }

  // --- Settings ----------------------------------------------------------

  async getUserSettings(): Promise<UserSettings> {
    const existing = await this.db.user_settings.get(this.userId)
    if (existing) return existing

    const row: UserSettings = {
      user_id: this.userId,
      setup_switch_minutes: DEFAULT_SETUP_SWITCH_MINUTES,
      // Ships null on purpose. The runway figure depends on the filmed-but-
      // unedited count, and a seeded guess would be indistinguishable from a
      // real one he had entered.
      opening_unedited_count: null,
      last_export_at: null,
      student_name: null,
      timezone: null,
      goal: null,
      wish: null,
      minutes_per_day: null,
      onboarded_at: null,
      updated_at: now(),
    }
    assertRow('user_settings', row)
    await this.tx([this.db.user_settings, this.db._outbox], async (tx) => {
      await tx.table('user_settings').put(row)
      this.enqueue(tx, 'user_settings', row.user_id, 'insert', row)
    })
    return row
  }

  async updateUserSettings(patch: Partial<Omit<UserSettings, 'user_id'>>): Promise<UserSettings> {
    const current = await this.getUserSettings()
    return this.tx([this.db.user_settings, this.db._outbox], async (tx) => {
      const row: UserSettings = { ...current, ...patch, updated_at: now() }
      assertRow('user_settings', row)
      await tx.table('user_settings').put(row)
      this.enqueue(tx, 'user_settings', row.user_id, 'update', row)
      return row
    })
  }

  async listTimeEstimates(): Promise<TimeEstimate[]> {
    const existing = await this.db.time_estimates.toArray()
    if (existing.length > 0) return existing

    // Seed the EST values from SPEC section 9 on first run. These are the
    // spec's own starting estimates, not measurements and not campaign data,
    // and every one of them is editable.
    const seeded: TimeEstimate[] = DEFAULT_TIME_ESTIMATES.map((e) => ({
      id: newId(),
      user_id: this.userId,
      ...e,
      updated_at: now(),
    }))
    for (const row of seeded) assertRow('time_estimates', row)

    await this.tx([this.db.time_estimates, this.db._outbox], async (tx) => {
      await tx.table('time_estimates').bulkAdd(seeded)
      for (const row of seeded) this.enqueue(tx, 'time_estimates', row.id, 'insert', row)
    })
    return seeded
  }

  async upsertTimeEstimate(estimate: Omit<TimeEstimate, 'id' | 'user_id'>): Promise<TimeEstimate> {
    await this.listTimeEstimates() // make sure the defaults exist first
    return this.tx([this.db.time_estimates, this.db._outbox], async (tx) => {
      const existing = (await tx
        .table('time_estimates')
        .where('[user_id+setup]')
        .equals([this.userId, estimate.setup])
        .first()) as TimeEstimate | undefined

      const row: TimeEstimate = {
        id: existing?.id ?? newId(),
        user_id: this.userId,
        ...estimate,
      }
      assertRow('time_estimates', row)
      await tx.table('time_estimates').put(row)
      this.enqueue(tx, 'time_estimates', row.id, existing ? 'update' : 'insert', row)
      return row
    })
  }

  // --- Backup ------------------------------------------------------------

  async exportAll(): Promise<BackupSnapshot> {
    const [
      campaigns,
      campaign_accounts,
      campaign_documents,
      campaign_fields,
      campaign_angles,
      campaign_hooks,
      campaign_rules,
      videos,
      video_posts,
      phase_events,
      work_sessions,
      warmup_events,
      earnings_events,
      campaign_payouts,
      side_income,
      plan_blocks,
      trybe_videos,
      ideate_notes,
      coach_notes,
      batches,
      batch_marks,
      bottlenecks,
      warmup_marks,
      calendar_events,
      calendar_choices,
      bonus_tiers,
      bonus_claims,
      time_estimates,
      user_settings,
    ] = await Promise.all([
      this.db.campaigns.toArray(),
      this.db.campaign_accounts.toArray(),
      this.db.campaign_documents.toArray(),
      this.db.campaign_fields.toArray(),
      this.db.campaign_angles.toArray(),
      this.db.campaign_hooks.toArray(),
      this.db.campaign_rules.toArray(),
      this.db.videos.toArray(),
      this.db.video_posts.toArray(),
      this.db.phase_events.toArray(),
      this.db.work_sessions.toArray(),
      this.db.warmup_events.toArray(),
      this.db.earnings_events.toArray(),
      this.db.campaign_payouts.toArray(),
      this.db.side_income.toArray(),
      this.db.plan_blocks.toArray(),
      this.db.trybe_videos.toArray(),
      this.db.ideate_notes.toArray(),
      this.db.coach_notes.toArray(),
      this.db.batches.toArray(),
      this.db.batch_marks.toArray(),
      this.db.bottlenecks.toArray(),
      this.db.warmup_marks.toArray(),
      this.db.calendar_events.toArray(),
      this.db.calendar_choices.toArray(),
      this.db.bonus_tiers.toArray(),
      this.db.bonus_claims.toArray(),
      this.db.time_estimates.toArray(),
      this.db.user_settings.toArray(),
    ])

    return {
      format_version: BACKUP_FORMAT_VERSION,
      exported_at: now(),
      campaigns,
      campaign_accounts,
      campaign_documents,
      campaign_fields,
      campaign_angles,
      campaign_hooks,
      campaign_rules,
      videos,
      video_posts,
      phase_events,
      work_sessions,
      warmup_events,
      earnings_events,
      campaign_payouts,
      side_income,
      plan_blocks,
      trybe_videos,
      ideate_notes,
      coach_notes,
      batches,
      batch_marks,
      bottlenecks,
      warmup_marks,
      calendar_events,
      calendar_choices,
      bonus_tiers,
      bonus_claims,
      time_estimates,
      user_settings,
    }
  }

  async importAll(snapshot: unknown): Promise<ImportResult> {
    const parsed = parseSnapshot(snapshot)

    // Validate everything before writing anything. A snapshot that fails on
    // its last row must leave the store exactly as it was - this is the backup
    // of record, and a half-applied restore is worse than a refused one.
    const counts: Record<string, number> = {}
    const rowsByTable = {} as Record<TableName, unknown[]>
    // Pull-only tables are the server's, so the device keeps what the pull
    // brought down: it is at least as new as any backup, and a row cleared
    // here would not come down again until the coach next edited it. Nothing
    // of theirs is restored from the snapshot, and nothing is queued.
    const restored = MIRRORED_TABLES.filter((table) => !PULL_ONLY_TABLES.has(table))
    for (const table of restored) {
      // A backup from an older build lacks the columns added since. They are
      // filled the way the database would fill them (completeRow) rather than
      // refused, or restored as undefined for a screen to trip over.
      const rows = (parsed[table] as unknown[]).map((row) =>
        typeof row === 'object' && row !== null ? completeRow(table, row as Record<string, unknown>) : row,
      )
      rows.forEach((row, i) => {
        try {
          assertRow(table, row as never)
        } catch (error) {
          const detail = error instanceof ConstraintError ? error.message : String(error)
          throw new DataError(`${table}[${i}] is not a valid row: ${detail}`)
        }
      })
      counts[table] = rows.length
      rowsByTable[table] = rows
    }

    await this.tx([...restored.map((t) => this.db.table(t)), this.db._outbox], async (tx) => {
        for (const table of restored) {
          await tx.table(table).clear()
          await tx.table(table).bulkAdd(rowsByTable[table] as never[])
        }
        // Anything queued described rows that no longer exist.
        await tx.table('_outbox').clear()
      })

    return { counts }
  }

  // --- The outbox --------------------------------------------------------

  async listPendingWrites(limit?: number): Promise<PendingWrite[]> {
    // Oldest first: the server is told things in the order they happened, so a
    // create always reaches it before the update that follows it.
    const all = (await this.db._outbox.orderBy('id').toArray()) as OutboxEntry[]
    const pending = limit === undefined ? all : all.slice(0, limit)
    return pending.map((entry) => ({
      id: entry.id,
      table_name: entry.table_name,
      row_id: entry.row_id,
      op: entry.op,
      payload: entry.payload,
      queued_at: entry.queued_at,
      attempts: entry.attempts,
      last_error: entry.last_error ?? null,
    }))
  }

  async markWriteSynced(id: number): Promise<void> {
    await this.db._outbox.delete(id)
  }

  async markWriteFailed(id: number, reason: string, countAttempt = true): Promise<void> {
    const entry = await this.db._outbox.get(id)
    if (!entry) return
    // Stays queued. A failed push is a thing the server has not been told yet,
    // which is exactly what the queue is for.
    const attempts = countAttempt ? entry.attempts + 1 : entry.attempts
    await this.db._outbox.put({ ...entry, attempts, last_error: reason })
  }

  async retryStuckWrites(): Promise<number> {
    // A write to a pull-only table is refused every time; reviving it would
    // only burn another five tries. (None can be queued - enqueue refuses
    // them - so this guards against one that got in some other way.)
    return this.db._outbox
      .filter((entry) => entry.attempts > 0 && !PULL_ONLY_TABLES.has(entry.table_name))
      .modify((entry) => {
        entry.attempts = 0
      })
  }

  async applyRemoteRow(table: TableName, row: unknown): Promise<void> {
    const incoming = row as Record<string, unknown>
    // A column the server did not send is not an opinion. A server provisioned
    // before a column existed sends rows without it, and the validator would
    // refuse the whole row - or, let through, the screens would read undefined
    // as a value. What this device already holds for that column stays, so
    // the server cannot turn a setting off by not knowing about it; what
    // nothing holds gets the column's own default (completeRow).
    const key = table === 'user_settings' ? 'user_id' : 'id'
    const existing = (await this.db.table(table).get(incoming[key] as string)) as
      | Record<string, unknown>
      | undefined
    const sent: Record<string, unknown> = {}
    for (const [column, value] of Object.entries(incoming)) if (value !== undefined) sent[column] = value
    const full = completeRow(table, { ...(existing ?? {}), ...sent }) as unknown as Record<string, unknown>
    assertRow(table, full as never)
    // No enqueue: this came from the server, and sending it straight back
    // would be an echo that never settles.
    await this.db.table(table).put(full)
  }

  async adoptServerRow(
    table: TableName,
    localId: string,
    remote: Record<string, unknown>,
    choose: (local: Record<string, unknown>, remote: Record<string, unknown>) => { winner: 'local' | 'remote' },
  ): Promise<'local' | 'remote' | 'gone'> {
    const serverId = remote.id
    if (typeof serverId !== 'string' || serverId === localId) {
      throw new DataError(`${table} ${localId}: the server's row has no other id to take`)
    }
    return this.tx([this.db.table(table), this.db._outbox], async (tx) => {
      // Every write queued under the old id is answered here, stuck ones too:
      // the server would refuse each of them for the same reason.
      await tx
        .table('_outbox')
        .where('table_name')
        .equals(table)
        .filter((entry: OutboxEntry) => entry.row_id === localId)
        .delete()

      const mine = (await tx.table(table).get(localId)) as Record<string, unknown> | undefined
      if (!mine) return 'gone'
      await tx.table(table).delete(localId)

      const { winner } = choose(mine, remote)
      if (winner === 'remote') {
        const full = completeRow(table, remote) as unknown as Record<string, unknown>
        assertRow(table, full as never)
        // From the server: not queued, it already has it.
        await tx.table(table).put(full)
        return 'remote'
      }

      // This device's edit is the newer one: it goes up under the server's id.
      const full = completeRow(table, { ...mine, id: serverId }) as unknown as Record<string, unknown>
      assertRow(table, full as never)
      await tx.table(table).put(full)
      this.enqueue(tx, table, serverId, 'update', full)
      return 'local'
    })
  }

  /** The current owner of every local row. */
  currentUserId(): string {
    return this.userId
  }

  async backfillOutbox(): Promise<number> {
    let queued = 0

    await this.tx(
      [...MIRRORED_TABLES.map((t) => this.db.table(t)), this.db._outbox],
      async (tx) => {
        for (const table of MIRRORED_TABLES) {
          // The server wrote these; it has them, and would refuse them back.
          if (PULL_ONLY_TABLES.has(table)) continue

          const rows = (await tx.table(table).toArray()) as {
            user_id: string
            id?: string | number
          }[]

          for (const row of rows) {
            // Another account's rows are not this device's to push.
            if (row.user_id !== this.userId) continue

            // Append-only tables insert and are deduplicated by client_id;
            // everything else upserts, so an update carries a row the server
            // has never seen just as well as one it has.
            const op = APPEND_ONLY.has(table) ? 'insert' : 'update'
            const rowId = table === 'user_settings' ? this.userId : String(row.id ?? '')

            this.enqueue(tx, table, rowId, op, row)
            queued++
          }
        }
      },
    )

    return queued
  }

  async claimRowsForUser(userId: string): Promise<ClaimResult> {
    const previousUserId = this.userId
    if (previousUserId === userId) {
      // Already claimed. Doing it again would be a no-op at best and, if
      // the id had drifted, a way to split the data between two owners.
      return { claimed: false, rowsClaimed: 0, pendingWritesRewritten: 0, previousUserId }
    }

    let rowsClaimed = 0
    let pendingWritesRewritten = 0

    await this.tx(
      [...MIRRORED_TABLES.map((t) => this.db.table(t)), this.db._outbox],
      async (tx) => {
        for (const table of MIRRORED_TABLES) {
          // Their user_id is the server's word on whom a note is for, never a
          // local id to replace, and they are never queued.
          if (PULL_ONLY_TABLES.has(table)) continue

          const rows = (await tx.table(table).toArray()) as {
            user_id: string
            id?: string
          }[]

          for (const row of rows) {
            if (row.user_id !== previousUserId) continue
            const claimedRow = completeRow(table, { ...row, user_id: userId }) as typeof row

            if (table === "user_settings") {
              // Keyed by user_id, so this is a move rather than an edit.
              await tx.table(table).delete(previousUserId)
              await tx.table(table).add(claimedRow)
            } else {
              await tx.table(table).put(claimedRow)
            }

            rowsClaimed++
            // phase_events and warmup_events are insert-only; the server has
            // never seen any of this, because sync does not run before sign-in.
            const op = APPEND_ONLY.has(table) ? "insert" : "update"
            const rowId =
              table === "user_settings" ? userId : (claimedRow.id ?? "")
            this.enqueue(tx, table, String(rowId), op, claimedRow)
          }
        }

        // Entries queued before sign-in still name the old owner. Left
        // alone they would reach the server and be refused by RLS.
        const queued = (await tx.table("_outbox").toArray()) as OutboxEntry[]
        for (const entry of queued) {
          if (PULL_ONLY_TABLES.has(entry.table_name)) continue
          const payload = entry.payload as { user_id?: string } | null
          if (!payload || payload.user_id !== previousUserId) continue
          await tx.table("_outbox").put({
            ...entry,
            payload: { ...payload, user_id: userId },
            row_id: entry.table_name === "user_settings" ? userId : entry.row_id,
          })
          pendingWritesRewritten++
        }
      },
    )

    // Only after the rows are committed. If the transaction had failed, the
    // adapter would still be pointing at the id its rows actually carry.
    this.userId = userId
    try {
      localStorage.setItem(USER_ID_KEY, userId)
    } catch {
      // Storage blocked. The rows are claimed either way; the next run just
      // mints a fresh local id and claims again on sign-in.
    }

    return { claimed: true, rowsClaimed, pendingWritesRewritten, previousUserId }
  }

  async reset(scope: ResetScope): Promise<void> {
    if (scope === 'everything') {
      await this.tx([...MIRRORED_TABLES.map((t) => this.db.table(t)), this.db._outbox], async (tx) => {
          for (const table of MIRRORED_TABLES) await tx.table(table).clear()
          await tx.table('_outbox').clear()
        })
      return
    }

    // 'today': discard today's plan without touching history, the ledger or
    // anything he actually worked on. Only videos owed for today that have
    // never moved - one phase_event, the creation row - are removed.
    //
    // NOTE: the spec says only "today only / everything", so which rows a
    // today-reset should take is an assumption, not a documented rule. This is
    // the conservative reading: it cannot destroy work or money.
    const today = localToday()
    await this.tx([this.db.videos,
      this.db.phase_events,
      this.db._outbox], async (tx) => {
        const todays = (await tx
          .table('videos')
          .where('owed_for_date')
          .equals(today)
          .toArray()) as Video[]

        for (const video of todays) {
          const events = await tx.table('phase_events').where('video_id').equals(video.id).count()
          if (events > 1) continue // he moved it; it is not just a plan any more
          if (video.phase === 'posted') continue // never touch the ledger
          await tx.table('videos').delete(video.id)
          await tx.table('phase_events').where('video_id').equals(video.id).delete()
        }
      })
  }
}

export const BACKUP_FORMAT_VERSION = 1

/** Validates the envelope of an imported snapshot. Row-level validation is the
 *  caller's next step; this only establishes that there are arrays to check. */
/** A mark's made_at: now, or a millisecond after the batch's latest mark when
 *  two presses land in the same millisecond - Undo takes back the newest, so
 *  the order has to be the order he pressed in. */
function nextMadeAt(marks: readonly { made_at: string }[], stamp: string): string {
  const latest = marks.reduce((max, m) => Math.max(max, Date.parse(m.made_at)), -Infinity)
  const at = Date.parse(stamp)
  return at > latest ? stamp : new Date(latest + 1).toISOString()
}

function parseSnapshot(snapshot: unknown): Record<TableName, unknown[]> {
  if (typeof snapshot !== 'object' || snapshot === null) {
    throw new DataError('import: expected a JSON object')
  }
  const record = snapshot as Record<string, unknown>

  const version = record.format_version
  if (version !== BACKUP_FORMAT_VERSION) {
    throw new DataError(
      `import: this backup is format version ${String(version)}, and this build reads version ${BACKUP_FORMAT_VERSION}`,
    )
  }

  const out = {} as Record<TableName, unknown[]>
  for (const table of MIRRORED_TABLES) {
    const rows = record[table]
    if (rows === undefined) {
      // A table absent from the snapshot restores as empty rather than
      // failing: an older export is still a usable backup.
      out[table] = []
      continue
    }
    if (!Array.isArray(rows)) throw new DataError(`import: ${table} must be an array`)
    out[table] = rows
  }
  return out
}
