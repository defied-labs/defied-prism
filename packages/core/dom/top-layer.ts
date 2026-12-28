/** One check per popup that belongs in the top layer; see `enterTopLayer`. */
const checks = new Set<() => void>();

/**
 * Puts `popup` in the browser's top layer (above every z-index) until the
 * returned function is called, except while it is inert: a modal opened from
 * inside the popup must cover it, and nothing in the top layer can be covered.
 * `onChange` runs when it leaves or comes back.
 */
export function enterTopLayer(popup: HTMLElement, onChange: () => void): () => void {
  const check = () => {
    const wanted = popup.closest("[inert]") === null;
    if (wanted === popup.hasAttribute("popover")) return false;
    if (wanted) {
      popup.setAttribute("popover", "manual");
      popup.showPopover();
    } else {
      // Also takes it out of the top layer
      popup.removeAttribute("popover");
    }
    return true;
  };
  const recheck = () => {
    if (check()) onChange();
  };
  check();
  checks.add(recheck);
  return () => {
    checks.delete(recheck);
    popup.removeAttribute("popover");
  };
}

/** Called when parts of the page became inert, or stopped being. */
export function recheckTopLayer(): void {
  for (const recheck of [...checks]) recheck();
}
