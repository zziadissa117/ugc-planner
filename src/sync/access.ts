// Whether this account's access is paused (docs/migrations/
// 0034_access_pauses.sql): he can shut a student out of the planner and let
// them back in, and nothing of theirs is deleted.
//
// The server refuses a paused account by itself. This is the other half: the
// planner lives on the device and works offline, so the app has to ask, and
// remember the answer.

import type { SupabaseClient } from '@supabase/supabase-js'

/** Kept on the device, so a paused planner stays paused offline, after a
 *  reload and after signing out. Only the server saying that a signed-in
 *  account has access clears it. */
const KEY = 'ugc-planner.access_paused'

export function rememberedPause(): boolean {
  try {
    return localStorage.getItem(KEY) !== null
  } catch {
    return false
  }
}

export function rememberPause(paused: boolean): void {
  try {
    if (paused) localStorage.setItem(KEY, new Date().toISOString())
    else localStorage.removeItem(KEY)
  } catch {
    // Storage blocked: asked again on the next pass.
  }
}

/** Asks the server about the signed-in account. Null when it could not be
 *  asked: whatever the device last knew stands. */
export async function askPaused(client: SupabaseClient): Promise<boolean | null> {
  const { data, error } = await client.rpc('access_paused')
  // No such function: the migration is not on this project, so nobody is.
  if (error?.code === 'PGRST202') return false
  return error || typeof data !== 'boolean' ? null : data
}
