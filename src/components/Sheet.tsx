// A small form over the screen: up from the bottom on a phone, in the middle
// on a laptop. Closed by its X, a tap outside it, or Escape; focus goes back
// to whatever opened it.

import { useEffect, useRef, type ReactNode } from 'react'
import { createPortal } from 'react-dom'

import { CloseIcon } from './icons'

export function Sheet({ title, onClose, children }: { title: string; onClose: () => void; children: ReactNode }) {
  const panel = useRef<HTMLDivElement>(null)
  const close = useRef(onClose)
  useEffect(() => {
    close.current = onClose
  }, [onClose])

  useEffect(() => {
    const opener = document.activeElement as HTMLElement | null
    // Straight into the first text box with a mouse. On a phone that would
    // throw the keyboard over the form before he has seen it.
    const typing = window.matchMedia?.('(pointer: fine)').matches
      ? panel.current?.querySelector<HTMLElement>('[data-first]')
      : null
    ;(typing ?? panel.current)?.focus({ preventScroll: true })

    // The page behind can be neither tabbed into nor scrolled.
    const page = document.getElementById('root')
    const overflow = document.body.style.overflow
    if (page) page.inert = true
    document.body.style.overflow = 'hidden'
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') close.current()
    }
    document.addEventListener('keydown', onKey)
    return () => {
      document.removeEventListener('keydown', onKey)
      document.body.style.overflow = overflow
      if (page) page.inert = false
      opener?.focus?.({ preventScroll: true })
    }
  }, [])

  // Rendered into <body>: the page sits inside an entrance animation, which
  // pins a `fixed` element to itself instead of the screen.
  return createPortal(
    <div
      className="fixed inset-0 z-50 flex items-end justify-center bg-black/65 sm:items-center sm:p-6"
      onClick={(event) => {
        if (event.target === event.currentTarget) onClose()
      }}
    >
      <div
        ref={panel}
        role="dialog"
        aria-modal="true"
        aria-label={title}
        tabIndex={-1}
        className="settle-in max-h-[92dvh] w-full max-w-md overflow-y-auto overscroll-contain rounded-t-3xl border border-edge bg-surface px-5 pt-4 shadow-[0_-24px_60px_-20px_rgba(0,0,0,0.9)] focus:outline-none sm:rounded-3xl"
        style={{ paddingBottom: 'calc(1.25rem + env(safe-area-inset-bottom))' }}
      >
        <div className="mb-4 flex items-center justify-between gap-4">
          <h2 className="display text-xl text-text">{title}</h2>
          <button
            type="button"
            aria-label="Close"
            onClick={onClose}
            className="press -mr-2 flex size-11 shrink-0 items-center justify-center rounded-full text-state-later transition-colors duration-200 hover:bg-white/[0.05] hover:text-text"
          >
            <CloseIcon className="h-5 w-5" />
          </button>
        </div>
        {children}
      </div>
    </div>,
    document.body,
  )
}
