// One box per video on POST, for people who post with Postiz. His ask: "since
// postiz usually cross posts everything, make it so people with postiz don't
// have so many buttons to click. if there is 2 videos to do, only have 2
// buttons and the logos of the platforms it gets posted to."
//
// On by itself for anyone with a Postiz key saved, and a switch in Setup for
// anyone who wants the other way: a choice made there wins. Whether a key is
// saved is remembered from the last time the app was told - POST's line of
// what is going out today, TODAY's Going out and Setup's Postiz key all ask -
// so POST knows it offline, and decides once when it opens: the boxes never
// change shape under his thumb. Kept on this device, like the money switch.
//
// It changes how POST is ticked, never what a tick is: a video's box ticks
// every account it owes through the same markPosted a tap on one platform
// uses, so it earns, counts and syncs exactly as those taps would.

const CHOICE_KEY = 'ugc-planner.post_one_box'
const POSTIZ_KEY = 'ugc-planner.postiz_key_saved'

function read(key: string): string | null {
  try {
    return localStorage.getItem(key)
  } catch {
    return null
  }
}

function write(key: string, value: string): void {
  try {
    localStorage.setItem(key, value)
  } catch {
    /* storage off: POST keeps the boxes it had */
  }
}

/** His choice in Setup, or - with none made - whether a Postiz key is saved. */
export function postOneBox(): boolean {
  const choice = read(CHOICE_KEY)
  if (choice === 'on') return true
  if (choice === 'off') return false
  return read(POSTIZ_KEY) === 'yes'
}

export function setPostOneBox(on: boolean): void {
  write(CHOICE_KEY, on ? 'on' : 'off')
}

/** What the server last said about a Postiz key on this account. Only ever
 *  told when it is sure - a key it could not read is not "no key". */
export function rememberPostizKey(saved: boolean): void {
  write(POSTIZ_KEY, saved ? 'yes' : 'no')
}

/** What an answer from Postiz says about a key: saved, not saved, or - a key
 *  the server could not read, which comes back unconnected with an error -
 *  nothing it is sure of. */
export function postizKeyFrom(answer: { connected: boolean; error?: string }): boolean | null {
  if (answer.connected) return true
  return answer.error ? null : false
}
