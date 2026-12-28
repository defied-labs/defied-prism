const FOCUSABLE = [
  "a[href]",
  "area[href]",
  "button:not([disabled])",
  "input:not([disabled]):not([type='hidden'])",
  "select:not([disabled])",
  "textarea:not([disabled])",
  "iframe",
  "audio[controls]",
  "video[controls]",
  "[contenteditable]:not([contenteditable='false'])",
  "[tabindex]",
].join(",");

function isHidden(el: Element, root: Element): boolean {
  for (let node: Element | null = el; node && node !== root.parentElement; node = node.parentElement) {
    if (node.hasAttribute("hidden") || node.hasAttribute("inert")) return true;
    const style = (node as HTMLElement).style;
    if (style && (style.display === "none" || style.visibility === "hidden")) return true;
  }
  return false;
}

/** Tabbable elements inside `container`, in DOM order. */
export function getFocusable(container: Element): HTMLElement[] {
  return Array.from(container.querySelectorAll<HTMLElement>(FOCUSABLE)).filter(
    (el) => el.tabIndex >= 0 && !isHidden(el, container),
  );
}

/** Active traps; only the topmost one acts, so nested modals don't fight over focus. */
const traps: HTMLElement[] = [];
const isTopTrap = (container: HTMLElement) => traps[traps.length - 1] === container;

/** Where focus goes back to when each container's trap is released. */
const origins = new WeakMap<HTMLElement, HTMLElement | null>();

/**
 * What had focus before `container` was trapped. Focus can already be inside:
 * an autoFocus field took it, or the trap was released and set again (React
 * StrictMode, an effect re-running), where the first answer still holds. Or it
 * can be nowhere: Safari doesn't focus a clicked button.
 */
function findOrigin(container: HTMLElement, opener: HTMLElement | null): HTMLElement | null {
  const active = container.ownerDocument.activeElement as HTMLElement | null;
  if (container.contains(active)) return origins.get(container) ?? opener;
  return active && active !== container.ownerDocument.body ? active : opener;
}

/**
 * A modal closed while another opened from inside it is still open: focus
 * can't leave the inner one yet, and what it would return to is going away.
 * The inner one takes over the outer one's origin. False if there is none.
 */
function handOver(container: HTMLElement): boolean {
  const inner = traps.filter((trap) => container.contains(origins.get(trap) ?? null));
  for (const trap of inner) origins.set(trap, origins.get(container) ?? null);
  return inner.length > 0;
}

/**
 * Focuses `target`, and again if focus didn't stick, for two browser
 * behaviours: focusing does nothing while the page is still inert
 * (hideOthers is undone after the trap: retried once this teardown is over),
 * and the mousedown of an outside click, which follows the pointerdown that
 * closed the modal, moves focus to `<body>` (retried in the next task). Not
 * if something else took focus, or the container was trapped again, meanwhile.
 */
function returnFocus(container: HTMLElement, target: HTMLElement | null) {
  if (!target?.isConnected) return;
  const doc = target.ownerDocument;
  target.focus();
  const retry = () => {
    const active = doc.activeElement;
    const unclaimed = !active || active === doc.body || container.contains(active);
    if (unclaimed && !traps.includes(container) && target.isConnected) target.focus();
  };
  queueMicrotask(retry);
  setTimeout(retry);
}

export interface FocusTrapOptions {
  /** Element to focus on activation; defaults to the first tabbable, then the container. */
  initialFocus?: HTMLElement | null;
  /** Return focus to the previously focused element on release (default true). */
  restoreFocus?: boolean;
  /**
   * What opened the container. Focus returns to it when nothing else on the
   * page had focus at activation (Safari doesn't focus a clicked button), or
   * when it was already inside (an autoFocus field).
   */
  opener?: HTMLElement | null;
}

/**
 * Keeps keyboard focus inside `container` until the returned function is
 * called. Tab / Shift+Tab wrap around; focus that escapes (e.g. a click on
 * the page) is pulled back. Traps nest: an inner trap suspends the outer one
 * until it is released.
 */
export function trapFocus(container: HTMLElement, options: FocusTrapOptions = {}): () => void {
  const doc = container.ownerDocument;
  origins.set(container, findOrigin(container, options.opener ?? null));

  const focusFirst = () => {
    const target = options.initialFocus ?? getFocusable(container)[0] ?? container;
    if (target === container && !container.hasAttribute("tabindex")) {
      container.setAttribute("tabindex", "-1");
    }
    target.focus();
  };

  const onKeyDown = (event: KeyboardEvent) => {
    if (event.key !== "Tab" || !isTopTrap(container)) return;
    const focusable = getFocusable(container);
    if (focusable.length === 0) {
      event.preventDefault();
      container.focus();
      return;
    }
    const first = focusable[0]!;
    const last = focusable[focusable.length - 1]!;
    const active = doc.activeElement;
    if (event.shiftKey && (active === first || !container.contains(active))) {
      event.preventDefault();
      last.focus();
    } else if (!event.shiftKey && (active === last || !container.contains(active))) {
      event.preventDefault();
      first.focus();
    }
  };

  const onFocusIn = (event: FocusEvent) => {
    if (isTopTrap(container) && !container.contains(event.target as Node)) focusFirst();
  };

  traps.push(container);
  doc.addEventListener("keydown", onKeyDown, true);
  doc.addEventListener("focusin", onFocusIn);
  focusFirst();

  return () => {
    const index = traps.lastIndexOf(container);
    if (index !== -1) traps.splice(index, 1);
    doc.removeEventListener("keydown", onKeyDown, true);
    doc.removeEventListener("focusin", onFocusIn);
    if (!handOver(container) && options.restoreFocus !== false) returnFocus(container, origins.get(container) ?? null);
  };
}
