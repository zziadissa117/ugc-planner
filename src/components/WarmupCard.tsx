// TODAY's way into the warm-up checklist (src/screens/Warmup.tsx), right under
// the calendar. It was one thin line far down the screen that only showed up
// once an account was being warmed up, and nobody found it: "make it a little
// bit more visible for the students to actually find it". So it is a tall row
// with its own icon, it is always in the same place, and it always says the
// next thing to do - how many steps are waiting today, or to choose the
// accounts.
//
// Like the batch line, the list itself is never on TODAY, and nothing here
// holds an account off posting.

import { Link } from 'react-router-dom'

import { loadWarmup, warmupToDo } from '../data/warmupChecklist'
import { useData } from '../data/useData'
import { useLoaded } from '../data/useLoaded'
import { CheckIcon, ChevronRightIcon, FlameIcon } from './icons'
import { CARD_CLASS } from './styles'

export function WarmupCard({ today }: { today: string }) {
  const data = useData()
  const [state] = useLoaded(() => loadWarmup(data, today), [data, today])

  // Held at its own height while it reads, so nothing under it jumps.
  if (!state) return <div aria-hidden className="h-[4.75rem]" />

  const { warming, choices } = state
  const toDo = warmupToDo(warming)
  const line =
    warming.length > 0
      ? `${warming.length} ${warming.length === 1 ? 'account' : 'accounts'}`
      : choices.length > 0
        ? 'Choose your accounts'
        : 'Get a new account ready'

  return (
    <Link
      to="/warmup"
      className={`${CARD_CLASS} press group flex min-h-[4.75rem] items-center gap-4 py-3 transition-colors duration-200 hover:border-edge-lit focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand`}
    >
      <span aria-hidden className="flex size-11 shrink-0 items-center justify-center rounded-full bg-brand/15 text-brand">
        <FlameIcon className="h-6 w-6" />
      </span>
      <span className="flex min-w-0 flex-1 flex-col">
        <span className="text-lg font-semibold text-text">Warm-up</span>
        <span className="meta text-text-dim">{line}</span>
      </span>
      {warming.length === 0 ? null : toDo > 0 ? (
        <span className="label numeric shrink-0 text-state-now">{toDo} to do today</span>
      ) : (
        <span className="label flex shrink-0 items-center gap-1.5 text-text-dim">
          <CheckIcon className="h-4 w-4" />
          Up to date
        </span>
      )}
      <ChevronRightIcon className="h-5 w-5 shrink-0 text-brand" />
    </Link>
  )
}
