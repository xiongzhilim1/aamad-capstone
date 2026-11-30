/** Gives focus back after a change that dropped it, and leaves it alone if the person has moved on. */
export function focusIfLost(el: HTMLElement | null) {
  if (!document.activeElement || document.activeElement === document.body) el?.focus();
}

/** Asks the next screen to take focus on one element, without putting anything in the address. */
let wanted: { id: string; until: number } | null = null;

export const focusAfterNavigation = (id: string) => { wanted = { id, until: Date.now() + 3000 }; };

/** Kept until it expires, not until first use: the screen can mount twice while it settles. */
export function takeFocusRequest(id: string) {
  if (wanted?.id === id && Date.now() < wanted.until) document.getElementById(id)?.focus();
}
