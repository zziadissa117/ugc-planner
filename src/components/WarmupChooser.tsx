// "Choose accounts": which accounts are being warmed up. His request: "I want
// to choose the accounts I want to warm up. Make it a feature that I can
// choose again, because some accounts don't need warmup, and it's annoying to
// remove all of them."
//
// Every account that could be warmed up, under its campaign, one tap each and
// one Save. Nothing is ever picked for him. It is the whole warm-up page while
// nothing is picked, and a sheet over it afterwards, where the accounts
// already being warmed up are ticked and can be un-ticked together.

import { useState } from 'react'

import { handleOf, type WarmupChoice } from '../data/warmupChecklist'
import { CheckIcon, PlatformGlyph } from './icons'
import { buttonClass } from './styles'

/** "Added Dec 3": what tells a new account from an old one. */
const added = (iso: string) => `Added ${new Date(iso).toLocaleDateString('en-US', { month: 'short', day: 'numeric' })}`

export function WarmupChooser({
  choices,
  inSheet = false,
  onSave,
}: {
  choices: readonly WarmupChoice[]
  inSheet?: boolean
  onSave: (picked: ReadonlySet<string>) => Promise<void>
}) {
  const [picked, setPicked] = useState<ReadonlySet<string>>(
    () => new Set(choices.filter((c) => c.picked).map((c) => c.account.id)),
  )
  const [saving, setSaving] = useState(false)

  const campaigns: { id: string; name: string; choices: WarmupChoice[] }[] = []
  for (const choice of choices) {
    const last = campaigns.at(-1)
    if (last?.id === choice.campaign.id) last.choices.push(choice)
    else campaigns.push({ id: choice.campaign.id, name: choice.campaign.name, choices: [choice] })
  }

  const toggle = (id: string) =>
    setPicked((held) => {
      const next = new Set(held)
      if (!next.delete(id)) next.add(id)
      return next
    })

  const save = async () => {
    setSaving(true)
    try {
      await onSave(picked)
    } finally {
      setSaving(false)
    }
  }

  return (
    <div className="flex flex-col gap-5">
      {campaigns.map((campaign) => (
        <div key={campaign.id} role="group" aria-label={campaign.name} className="flex flex-col gap-2">
          <p className="label break-words text-state-later">{campaign.name}</p>
          <div className={inSheet ? 'flex flex-col' : 'grid gap-x-12 sm:grid-cols-2 xl:grid-cols-3'}>
            {campaign.choices.map(({ account, judged }) => {
              const on = picked.has(account.id)
              const handle = handleOf(account.handle)
              return (
                <button
                  key={account.id}
                  type="button"
                  role="checkbox"
                  aria-checked={on}
                  aria-label={`${account.platform} ${handle}`}
                  onClick={() => toggle(account.id)}
                  className={`press flex min-h-tap items-center gap-3 border-t py-2.5 text-left transition-colors duration-200 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand ${
                    on ? 'border-brand/60' : 'border-edge hover:border-edge-lit'
                  }`}
                >
                  <PlatformGlyph platform={account.platform} className={`h-5 w-5 shrink-0 ${on ? 'text-text' : 'text-text-dim'}`} />
                  <span className="flex min-w-0 flex-1 flex-col">
                    <span className={`break-all text-base font-semibold ${on ? 'text-text' : 'text-text-dim'}`}>{handle}</span>
                    <span className="meta text-state-later">{judged ? 'Warm-up finished' : added(account.created_at)}</span>
                  </span>
                  <span
                    aria-hidden
                    className={`flex h-6 w-6 shrink-0 items-center justify-center rounded-full border-2 transition-colors duration-200 ${
                      on ? 'border-transparent bg-brand text-ink' : 'border-edge-lit'
                    }`}
                  >
                    {on ? <CheckIcon className="draw-check h-4 w-4" /> : null}
                  </span>
                </button>
              )
            })}
          </div>
        </div>
      ))}

      {/* Always in reach, however long the list: over the sheet's own bottom
          edge, or just above the tabs on the page. */}
      <div
        className={`sticky z-10 ${inSheet ? '-mx-5 bg-surface px-5 pt-3' : 'pointer-events-none -mx-gutter bg-[linear-gradient(to_top,var(--color-ink)_70%,transparent)] px-gutter pb-3 pt-8 [&>*]:pointer-events-auto'}`}
        style={
          inSheet
            ? { bottom: 'calc(-1.25rem - env(safe-area-inset-bottom))', paddingBottom: 'calc(1.25rem + env(safe-area-inset-bottom))', marginBottom: 'calc(-1.25rem - env(safe-area-inset-bottom))' }
            : { bottom: 'calc(3.5rem + env(safe-area-inset-bottom))' }
        }
      >
        <button
          type="button"
          disabled={saving || (!inSheet && picked.size === 0)}
          onClick={() => void save()}
          className={`${buttonClass('now')} w-full ${inSheet ? '' : 'sm:max-w-md'}`}
        >
          {inSheet ? 'Save' : picked.size === 0 ? 'Pick an account' : `Warm up ${picked.size} ${picked.size === 1 ? 'account' : 'accounts'}`}
        </button>
      </div>
    </div>
  )
}
