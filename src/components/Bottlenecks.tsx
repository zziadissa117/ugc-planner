// BOTTLENECKS - at the very top of TODAY, what is holding him back: "at the
// top I can also log all my bottle necks that I need to focus on."
//
// One line to type one in. The open ones are listed in the order he logged
// them; a tap on the circle marks one solved and takes it off the list. A
// solved one is kept (bottlenecks.solved_at), behind "3 solved", where it can
// be brought back. Nothing is deleted.

import { useState } from 'react'

import { BOTTLENECK_MAX_LENGTH } from '../data/constraints'
import { useData } from '../data/useData'
import { useLoaded } from '../data/useLoaded'
import { CheckIcon } from './icons'
import { INPUT_CLASS } from './styles'
import { Button, Card, SectionLabel } from './ui'

export function Bottlenecks() {
  const data = useData()
  const [rows, reload] = useLoaded(() => data.listBottlenecks(), [data])
  const [draft, setDraft] = useState('')
  const [showSolved, setShowSolved] = useState(false)

  if (!rows) return null

  const open = rows.filter((row) => row.solved_at === null)
  const solved = rows
    .filter((row) => row.solved_at !== null)
    .sort((a, b) => Date.parse(b.solved_at!) - Date.parse(a.solved_at!))

  const add = async () => {
    const body = draft.trim()
    if (!body) return
    await data.addBottleneck(body)
    setDraft('')
    await reload()
  }

  const setSolved = async (id: string, done: boolean) => {
    await data.setBottleneckSolved(id, done)
    await reload()
  }

  return (
    <section className="flex flex-col gap-3" aria-label="Bottlenecks">
      <SectionLabel trailing={open.length > 0 ? `${open.length} to fix` : undefined}>Bottlenecks</SectionLabel>
      <Card className="px-4 py-1.5">
        {open.length > 0 ? (
          <ul aria-label="To fix" className="flex flex-col divide-y divide-rule">
            {open.map((row) => (
              <li key={row.id} className="flex items-start gap-3 py-2.5">
                <button
                  type="button"
                  aria-label={`Solved: ${row.body}`}
                  onClick={() => void setSolved(row.id, true)}
                  className="press mt-0.5 flex h-6 w-6 shrink-0 items-center justify-center rounded-full border-2 border-state-now/70 transition-colors duration-200 hover:border-state-now hover:bg-white/[0.06]"
                />
                <span className="min-w-0 flex-1 whitespace-pre-wrap break-words text-base text-text">{row.body}</span>
              </li>
            ))}
          </ul>
        ) : null}

        <form
          className={`flex items-center gap-2 py-2 ${open.length > 0 ? 'border-t border-rule' : ''}`}
          onSubmit={(event) => {
            event.preventDefault()
            void add()
          }}
        >
          <input
            type="text"
            aria-label="New bottleneck"
            placeholder="What's holding you back?"
            maxLength={BOTTLENECK_MAX_LENGTH}
            value={draft}
            onChange={(event) => setDraft(event.target.value)}
            className={`${INPUT_CLASS} min-w-0 flex-1 text-base`}
          />
          <Button type="submit" size="small" variant={draft.trim() ? 'now' : 'quiet'} disabled={!draft.trim()}>
            Add
          </Button>
        </form>

        {solved.length > 0 ? (
          <div className="border-t border-rule py-2">
            <button
              type="button"
              aria-expanded={showSolved}
              onClick={() => setShowSolved((shown) => !shown)}
              className="meta font-semibold text-state-later transition-colors duration-200 hover:text-text"
            >
              {showSolved ? 'Hide solved' : `${solved.length} solved`}
            </button>
            {showSolved ? (
              <ul aria-label="Solved" className="settle-in mt-1 flex flex-col">
                {solved.map((row) => (
                  <li key={row.id} className="flex items-start gap-3 py-1.5">
                    <CheckIcon className="mt-0.5 h-5 w-5 shrink-0 text-state-later" />
                    <span className="min-w-0 flex-1 whitespace-pre-wrap break-words text-sm text-state-later line-through">{row.body}</span>
                    <button
                      type="button"
                      onClick={() => void setSolved(row.id, false)}
                      className="meta shrink-0 font-semibold text-brand transition-colors duration-200 hover:text-text"
                    >
                      Bring back
                    </button>
                  </li>
                ))}
              </ul>
            ) : null}
          </div>
        ) : null}
      </Card>
    </section>
  )
}
