// The email box that sends a sign-in link: SETUP, and the paused page when
// nobody is signed in.

import { useState } from 'react'

import type { AuthControls } from '../sync'
import { INPUT_CLASS } from './styles'
import { Button } from './ui'

export function SignInForm({ auth }: { auth: AuthControls }) {
  const [email, setEmail] = useState('')
  return (
    <>
      <div className="flex gap-2">
        <input
          type="email"
          inputMode="email"
          autoComplete="email"
          value={email}
          onChange={(event) => setEmail(event.target.value)}
          placeholder="you@example.com"
          disabled={auth.requestStatus === 'sending' || auth.requestStatus === 'sent'}
          className={`${INPUT_CLASS} min-w-0 flex-1 disabled:text-state-later`}
        />
        <Button
          onClick={() => void auth.requestLink(email)}
          disabled={
            email.trim() === '' || auth.requestStatus === 'sending' || auth.requestStatus === 'sent'
          }
        >
          {auth.requestStatus === 'sending' ? 'Sending...' : 'Send link'}
        </Button>
      </div>
      {auth.requestStatus === 'sent' ? (
        <p className="text-base text-state-posted">Check your email for the sign-in link.</p>
      ) : null}
      {auth.requestStatus === 'error' ? (
        <p className="text-base text-state-blocked">{auth.requestError}</p>
      ) : null}
    </>
  )
}
