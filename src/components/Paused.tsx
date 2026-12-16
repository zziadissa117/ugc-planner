// What a student sees while their access is paused: this, in place of the
// whole app. He pauses and resumes it on the student's page under /coach.
// Everything on the device is kept, and it comes back by itself - the app
// asks again every 30 seconds while it is open (AuthProvider).

import { useState } from 'react'

import type { AuthControls } from '../sync'
import { Glow } from './Glow'
import { SignInForm } from './SignInForm'
import { Button, ScreenHeader } from './ui'

export function Paused({ auth }: { auth: AuthControls }) {
  const [answer, setAnswer] = useState<'asking' | 'still' | 'unreachable' | null>(null)

  const check = async () => {
    setAnswer('asking')
    const paused = await auth.checkPaused().catch(() => null)
    // False takes this page away.
    setAnswer(paused === null ? 'unreachable' : 'still')
  }

  return (
    <div className="relative isolate flex min-h-dvh flex-col gap-10 px-gutter pb-8 pt-5 text-text">
      <Glow />
      <img src="/roadmap/logo-cover.png" alt="UGC Roadmap" className="h-8 w-auto self-start" />
      <main className="rise-in flex w-full flex-col gap-7">
        <ScreenHeader title="Your access is paused" meta="Message Ziad to get back in. Everything you saved is kept." />
        {auth.email ? (
          <div className="flex flex-col items-start gap-4">
            <Button variant="now" onClick={() => void check()} disabled={answer === 'asking'}>
              {answer === 'asking' ? 'Checking...' : 'Check again'}
            </Button>
            <p role="status" className="text-base text-state-later">
              {answer === 'still' ? 'Still paused.' : answer === 'unreachable' ? "Couldn't check. Try again when you're online." : ''}
            </p>
            <p className="text-base text-state-later">
              Signed in as <span className="text-text-dim">{auth.email}</span>.{' '}
              <button type="button" onClick={() => void auth.signOut()} className="font-semibold text-brand hover:text-text">
                Use another account
              </button>
            </p>
          </div>
        ) : auth.ready ? (
          <div className="flex flex-col gap-3 sm:max-w-xl">
            <p className="text-base text-text-dim">Sign in to check again.</p>
            <SignInForm auth={auth} />
          </div>
        ) : null}
      </main>
    </div>
  )
}
