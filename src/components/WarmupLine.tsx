// TODAY's warm-up line, directly above the timer "used for warm-ups": one
// line that says how many checklist steps are waiting on him today and opens
// the checklist (src/screens/Warmup.tsx). Like the batch line, the list itself
// is never on TODAY.
//
// Hidden when no account is being warmed up, which is most days.

import { Link } from 'react-router-dom'

import { loadWarmup, warmupToDo } from '../data/warmupChecklist'
import { useData } from '../data/useData'
import { useLoaded } from '../data/useLoaded'
import { CheckIcon, ChevronRightIcon } from './icons'

export function WarmupLine({ today }: { today: string }) {
  const data = useData()
  const [state] = useLoaded(() => loadWarmup(data, today), [data, today])

  if (!state || state.warming.length === 0) return null
  const toDo = warmupToDo(state.warming)

  return (
    <Link
      to="/warmup"
      className="group -my-3 flex min-h-tap items-center gap-3 py-3 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand focus-visible:ring-offset-4 focus-visible:ring-offset-ink"
    >
      <span className="kicker shrink-0">Warm-up</span>
      <span aria-hidden className="h-px flex-1 bg-rule" />
      {toDo > 0 ? (
        <span className="label numeric shrink-0 text-text">{toDo} to do today</span>
      ) : (
        <span className="label flex shrink-0 items-center gap-1.5 text-text">
          <CheckIcon className="h-4 w-4" />
          Up to date
        </span>
      )}
      <ChevronRightIcon className="h-4 w-4 shrink-0 text-brand" />
    </Link>
  )
}
