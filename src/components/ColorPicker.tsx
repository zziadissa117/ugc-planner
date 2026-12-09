// Picking a colour for something on the calendar: a row of them, then any
// colour at all from the device's own picker.

import { CALENDAR_COLORS, inkOn } from '../data/calendar'
import { CheckIcon, PlusIcon } from './icons'

const DOT =
  'press flex size-9 shrink-0 items-center justify-center rounded-full ring-offset-2 ring-offset-surface transition-shadow duration-200 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand'

export function ColorPicker({
  label,
  value,
  usual,
  onPick,
}: {
  label: string
  /** The colour it has, or null for the usual one. */
  value: string | null
  /** The colour it has when he picks none, for the things that have one. */
  usual?: string
  onPick: (color: string | null) => void
}) {
  const own = value !== null && !CALENDAR_COLORS.some((c) => c.hex === value) ? value : null
  const ring = (on: boolean) => (on ? 'ring-2 ring-white' : '')

  return (
    <div role="group" aria-label={label} className="flex flex-wrap gap-2.5">
      {usual ? (
        <button
          type="button"
          aria-label="Usual color"
          aria-pressed={value === null}
          onClick={() => onPick(null)}
          className={`${DOT} ${ring(value === null)}`}
          style={{ background: usual, color: inkOn(usual) }}
        >
          {value === null ? <CheckIcon className="h-4 w-4" strokeWidth={2.5} /> : null}
        </button>
      ) : null}
      {CALENDAR_COLORS.map(({ name, hex }) => (
        <button
          key={hex}
          type="button"
          aria-label={name}
          aria-pressed={value === hex}
          onClick={() => onPick(hex)}
          className={`${DOT} ${ring(value === hex)}`}
          style={{ background: hex, color: inkOn(hex) }}
        >
          {value === hex ? <CheckIcon className="h-4 w-4" strokeWidth={2.5} /> : null}
        </button>
      ))}
      {/* The device's own picker, laid over the dot so a tap opens it. */}
      <span
        className={`${DOT} relative overflow-hidden focus-within:ring-2 focus-within:ring-brand ${ring(own !== null)}`}
        style={
          own
            ? { background: own, color: inkOn(own) }
            : { background: 'conic-gradient(#dd4b50, #efc142, #2c9c5c, #36a5e8, #8e5cf0, #dd4b50)', color: '#ffffff' }
        }
      >
        {own ? <CheckIcon className="h-4 w-4" strokeWidth={2.5} /> : <PlusIcon className="h-4 w-4" strokeWidth={2.5} />}
        <input
          type="color"
          aria-label="Any color"
          value={value ?? usual ?? CALENDAR_COLORS[0].hex}
          onChange={(event) => onPick(event.target.value.toLowerCase())}
          className="absolute inset-0 size-full cursor-pointer opacity-0"
        />
      </span>
    </div>
  )
}
