// Whether POST shows money. His ask: "the money being shown [on] the post
// section, is optional to see? I can take it on or off in the settings."
//
// Only what POST draws. Every tick still earns, side income is still counted,
// and CAMPAIGNS shows its money as before - so turning it back on shows the
// day's true figure, never one that started over. Kept on this device, like
// the sound and the list or network view: hiding it on the phone he films
// with need not hide it on the laptop.

const HIDDEN_KEY = 'ugc-planner.post_money_hidden'

/** Shown until it is turned off in Setup. */
export function postMoneyShown(): boolean {
  try {
    return localStorage.getItem(HIDDEN_KEY) !== 'true'
  } catch {
    return true
  }
}

export function setPostMoneyShown(shown: boolean): void {
  try {
    localStorage.setItem(HIDDEN_KEY, String(!shown))
  } catch {
    /* storage off: POST keeps showing it */
  }
}
