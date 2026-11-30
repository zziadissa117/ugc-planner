// TODAY's batch line, directly above Going out - where he asked for it ("put
// it on top of going out") - and one line tall, because the list "does not
// make the day longer at all": the campaigns, their +1s and the setup are on
// the batch page (src/screens/Batch.tsx), one tap away.
//
// With no batch it says "Plan a batch". With one, the hairline every section
// caption has becomes its progress - edited solid, filmed faint - and the end
// of the line says how many are edited.

import { Link } from 'react-router-dom'

import { batchRows, batchTotals, openBatch } from '../data/batch'
import { useData } from '../data/useData'
import { useLoaded } from '../data/useLoaded'
import { CheckIcon, ChevronRightIcon } from './icons'

export function BatchLine({ today }: { today: string }) {
  const data = useData()
  const [state] = useLoaded(async () => {
    const open = openBatch(await data.listBatches(), today)
    if (!open) return { open: null, totals: null }
    const [marks, campaigns] = await Promise.all([data.listBatchMarks(open.id), data.listCampaigns()])
    return { open, totals: batchTotals(batchRows(marks, campaigns)) }
  }, [data, today])

  // Held at its own height while it reads, so Going out never jumps.
  if (!state) return <div aria-hidden className="h-8" />

  const { totals } = state
  const share = (n: number) => (totals && totals.planned > 0 ? `${Math.min(100, (n / totals.planned) * 100)}%` : '0%')

  return (
    <Link
      to="/batch"
      className="group -my-3 flex min-h-tap items-center gap-3 py-3 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand focus-visible:ring-offset-4 focus-visible:ring-offset-ink"
    >
      <span className="kicker shrink-0">Batch</span>
      {totals ? (
        <>
          <span aria-hidden className="relative h-1 flex-1 overflow-hidden rounded-full bg-white/[0.07]">
            <span className="absolute inset-y-0 left-0 rounded-full bg-brand/35" style={{ width: share(totals.filmed) }} />
            <span className="absolute inset-y-0 left-0 rounded-full bg-brand" style={{ width: share(totals.edited) }} />
          </span>
          {totals.done ? (
            <span className="label flex shrink-0 items-center gap-1.5 text-text">
              <CheckIcon className="draw-check h-4 w-4" />
              Batch done
            </span>
          ) : (
            <span className="label numeric shrink-0 text-text">
              {totals.edited} of {totals.planned} edited
            </span>
          )}
        </>
      ) : (
        <>
          <span aria-hidden className="h-px flex-1 bg-rule" />
          <span className="label shrink-0 text-brand transition-colors duration-200 group-hover:text-text">Plan a batch</span>
        </>
      )}
      <ChevronRightIcon className="h-4 w-4 shrink-0 text-brand" />
    </Link>
  )
}
