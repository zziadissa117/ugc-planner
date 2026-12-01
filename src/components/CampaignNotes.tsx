// NOTES on TODAY - every note he put in for each campaign, "visible without
// making a long list, and we can see every single note."
//
// One small tile per campaign that has notes, two or three across like Going
// out: its name, how many notes, and the start of the newest. A tap opens all
// of that campaign's notes, in full, right under the tile's row - one campaign
// at a time, and no tile moves.
//
// The notes are his own two kinds: the "Notes" box on the campaign page
// (campaign_fields 'notes') and his IDEATE notes (ideate_notes, by week and
// sometimes by account). Read only here; they are written where they live.

import { Fragment, useId, useState } from 'react'
import { Link } from 'react-router-dom'

import { campaignsInOrder, instant, shortDay } from '../data/ideate'
import type { Campaign, CampaignAccount, IdeateNote } from '../data/schema'
import { useData } from '../data/useData'
import { useLoaded } from '../data/useLoaded'
import { SectionLabel, Card } from './ui'

interface CampaignNotesRow {
  campaign: Campaign
  /** The campaign page's Notes box, when it has anything in it. */
  pageNote: string | null
  /** His IDEATE notes on it, the latest week first. */
  notes: IdeateNote[]
  accounts: CampaignAccount[]
}

function firstLine(text: string): string {
  return text.split('\n').find((line) => line.trim() !== '')?.trim() ?? ''
}

export function CampaignNotes() {
  const data = useData()
  const [rows] = useLoaded(async (): Promise<CampaignNotesRow[]> => {
    const [campaigns, accounts, notes] = await Promise.all([data.listCampaigns(), data.listCampaignAccounts(), data.listIdeateNotes()])
    const ordered = campaignsInOrder(campaigns, accounts).filter((c) => c.archived_at === null)
    const fields = await Promise.all(ordered.map((c) => data.listCampaignFields(c.id)))
    return ordered
      .map((campaign, i) => ({
        campaign,
        pageNote: fields[i].find((f) => f.field_key === 'notes')?.field_value?.trim() || null,
        notes: notes
          .filter((n) => n.campaign_id === campaign.id)
          // The latest week first, and within a week the one written last.
          .sort(
            (a, b) =>
              b.week_start.localeCompare(a.week_start) || instant(b.created_at) - instant(a.created_at) || b.id.localeCompare(a.id),
          ),
        accounts: accounts.filter((a) => a.campaign_id === campaign.id),
      }))
      .filter((row) => row.pageNote !== null || row.notes.length > 0)
  }, [data])
  const [open, setOpen] = useState<string | null>(null)

  // Nothing written yet: nothing on TODAY for it.
  if (!rows || rows.length === 0) return null

  const total = rows.reduce((sum, row) => sum + row.notes.length + (row.pageNote ? 1 : 0), 0)

  return (
    <section className="flex flex-col gap-3" aria-label="Notes">
      <SectionLabel trailing={`${total} ${total === 1 ? 'note' : 'notes'}`}>Notes</SectionLabel>
      <Card className="p-3">
        {/* Dense, so an open campaign's notes - a full-width item right
            after its tile - drop under that tile's row and the rest of the
            row stays put. */}
        <ul className="grid grid-flow-row-dense grid-cols-2 gap-2 sm:grid-cols-3">
          {rows.map((row) => (
            <NotesTile
              key={row.campaign.id}
              row={row}
              open={open === row.campaign.id}
              onToggle={() => setOpen((current) => (current === row.campaign.id ? null : row.campaign.id))}
            />
          ))}
        </ul>
      </Card>
    </section>
  )
}

function NotesTile({ row, open, onToggle }: { row: CampaignNotesRow; open: boolean; onToggle: () => void }) {
  const panel = useId()
  const count = row.notes.length + (row.pageNote ? 1 : 0)
  const newest = row.notes[0]?.body ?? row.pageNote ?? ''
  const handleOf = (accountId: string | null) => {
    const handle = row.accounts.find((a) => a.id === accountId)?.handle?.trim().replace(/^@+/, '')
    return handle ? `@${handle}` : null
  }

  return (
    <Fragment>
      <li className="min-w-0">
        <button
          type="button"
          aria-expanded={open}
          aria-controls={panel}
          onClick={onToggle}
          title={row.campaign.name}
          className={`press flex h-full min-h-tap w-full flex-col gap-1 rounded-xl px-3 py-2.5 text-left transition-colors duration-200 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand ${
            open ? 'bg-brand/10 ring-1 ring-brand/50' : 'bg-white/[0.03] hover:bg-white/[0.06]'
          }`}
        >
          <span className="flex items-baseline justify-between gap-2">
            <span className="min-w-0 truncate text-sm font-semibold text-text">{row.campaign.name}</span>
            <span className="meta numeric shrink-0 text-state-later">{count}</span>
          </span>
          <span className="meta line-clamp-2 text-text-dim">{firstLine(newest)}</span>
        </button>
      </li>

      {open ? (
        <li id={panel} className="settle-in col-span-full">
          <ul aria-label={`${row.campaign.name} notes`} className="flex flex-col divide-y divide-rule rounded-xl bg-white/[0.02] px-3">
            {row.notes.map((note) => {
              const handle = handleOf(note.account_id)
              return (
                <li key={note.id} className="flex flex-col gap-1 py-2.5">
                  <span className="meta text-state-later">
                    Week of {shortDay(note.week_start)}
                    {handle ? ` · ${handle}` : ''}
                  </span>
                  <span className="whitespace-pre-wrap break-words text-base text-text">{note.body}</span>
                </li>
              )
            })}
            {row.pageNote ? (
              <li className="flex flex-col gap-1 py-2.5">
                <span className="meta text-state-later">Campaign page</span>
                <span className="whitespace-pre-wrap break-words text-base text-text">{row.pageNote}</span>
              </li>
            ) : null}
            <li className="flex gap-4 py-2.5">
              <Link to="/ideate" className="meta font-semibold text-brand transition-colors duration-200 hover:text-text">
                Write in IDEATE
              </Link>
              <Link to={`/campaigns/${row.campaign.id}`} className="meta font-semibold text-brand transition-colors duration-200 hover:text-text">
                Campaign page
              </Link>
            </li>
          </ul>
        </li>
      ) : null}
    </Fragment>
  )
}
