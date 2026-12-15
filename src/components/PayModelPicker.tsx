// How a campaign pays: Base, CPM, % of ad spend, % of GMV, Base + CPM - one
// pill each, with a little "i" that says what it means: "add a little i hover
// to clarify which each means".
//
// A hover shows it with a mouse. A phone has no hover, so a tap on the "i"
// opens it and a tap anywhere else (or Escape) closes it. It opens under the
// whole row, full width, so it never runs off a phone's edge, and over what
// is below rather than pushing it down.

import { useEffect, useId, useRef, useState } from 'react'

import { PAY_MODELS, type PayModelOption } from '../data/payModel'
import type { PayModel } from '../data/schema'
import { InfoIcon } from './icons'

export function PayModelPicker({
  value,
  onChange,
  labelledBy,
  options = PAY_MODELS,
}: {
  value: PayModel
  onChange: (next: PayModel) => void
  /** The id of the question this answers. */
  labelledBy: string
  /** The kinds of pay to offer: all of them unless the campaign rules some out. */
  options?: readonly PayModelOption[]
}) {
  const [hovered, setHovered] = useState<PayModel | null>(null)
  const [pinned, setPinned] = useState<PayModel | null>(null)
  const root = useRef<HTMLDivElement>(null)
  const tipId = useId()
  const shown = options.find((option) => option.id === (pinned ?? hovered)) ?? null

  useEffect(() => {
    if (pinned === null) return
    const away = (event: PointerEvent) => {
      if (!root.current?.contains(event.target as Node)) setPinned(null)
    }
    const escape = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setPinned(null)
    }
    document.addEventListener('pointerdown', away)
    document.addEventListener('keydown', escape)
    return () => {
      document.removeEventListener('pointerdown', away)
      document.removeEventListener('keydown', escape)
    }
  }, [pinned])

  return (
    <div ref={root} className="relative">
      <div role="radiogroup" aria-labelledby={labelledBy} className="flex flex-wrap gap-2">
        {options.map((option) => {
          const on = option.id === value
          const open = shown?.id === option.id
          return (
            <div
              key={option.id}
              className={[
                'flex min-h-11 items-center rounded-full border transition-colors duration-200',
                on ? 'border-brand/70 bg-brand/10' : 'border-edge hover:border-edge-lit',
              ].join(' ')}
            >
              <button
                type="button"
                role="radio"
                aria-checked={on}
                onClick={() => {
                  setPinned(null)
                  onChange(option.id)
                }}
                className={`press flex min-h-11 items-center rounded-l-full pl-4 pr-1 text-sm font-semibold transition-colors duration-200 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand ${
                  on ? 'text-text' : 'text-text-dim hover:text-text'
                }`}
              >
                {option.label}
              </button>
              <button
                type="button"
                aria-label={`What ${option.label} means`}
                aria-expanded={open}
                aria-controls={open ? tipId : undefined}
                onPointerEnter={(event) => {
                  if (event.pointerType === 'mouse') setHovered(option.id)
                }}
                onPointerLeave={(event) => {
                  if (event.pointerType === 'mouse') setHovered((current) => (current === option.id ? null : current))
                }}
                onClick={() => setPinned((current) => (current === option.id ? null : option.id))}
                className={`mr-1 flex h-9 w-9 shrink-0 items-center justify-center rounded-full transition-colors duration-200 hover:text-text focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand ${
                  open ? 'text-text' : 'text-state-later'
                }`}
              >
                <InfoIcon className="h-[1.125rem] w-[1.125rem]" />
              </button>
            </div>
          )
        })}
      </div>

      {shown ? (
        <div
          id={tipId}
          role="tooltip"
          className="pop-in absolute inset-x-0 top-full z-30 mt-2 sm:right-auto sm:max-w-md rounded-2xl border border-edge-lit bg-surface-raised px-4 py-3 shadow-[0_16px_40px_rgba(0,0,0,0.55)]"
        >
          <p className="text-sm font-semibold text-text">{shown.label}</p>
          <p className="mt-1 text-sm leading-relaxed text-text-dim">{shown.means}</p>
        </div>
      ) : null}
    </div>
  )
}
