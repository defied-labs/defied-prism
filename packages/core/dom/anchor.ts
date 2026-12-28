import { autoUpdate, computePosition, flip, limitShift, offset, platform, shift, size } from "@floating-ui/dom";

import { enterTopLayer } from "./top-layer";

export type AnchorSide = "top" | "bottom" | "left" | "right";
export type AnchorAlign = "start" | "center" | "end";

export interface AnchorOptions {
  /**
   * Preferred side (default "bottom"). The popup flips to the opposite one
   * when it doesn't fit; from left or right, to above or below if neither does.
   */
  side?: AnchorSide;
  /** Alignment along that side (default "start", which follows the reading direction). */
  align?: AnchorAlign;
}

/** Smallest distance kept between a popup and the edge of the viewport, in px. */
const VIEWPORT_PADDING = 8;

/** The margin between a popup and its anchor: the recipe's gap. */
const FACING_MARGIN = {
  top: "margin-bottom",
  bottom: "margin-top",
  left: "margin-right",
  right: "margin-left",
} as const;

/**
 * What the enter and exit keyframes read (prism-roll-*, prism-zoom-*), per
 * side. A recipe sets these for the side it was asked for; they are only
 * overridden once the popup has flipped to the other one.
 */
const MOTION: Record<AnchorSide, Record<string, string>> = {
  top: {
    "transform-origin": "bottom",
    "--prism-roll-y": "1",
    "--prism-roll-top": "100%",
    "--prism-roll-bottom": "0",
    "--prism-zoom-x": "0px",
    "--prism-zoom-y": "0.5rem",
  },
  bottom: {
    "transform-origin": "top",
    "--prism-roll-y": "-1",
    "--prism-roll-top": "0",
    "--prism-roll-bottom": "100%",
    "--prism-zoom-x": "0px",
    "--prism-zoom-y": "-0.5rem",
  },
  left: { "--prism-zoom-x": "0.5rem" },
  right: { "--prism-zoom-x": "-0.5rem" },
};

/** Sets inline styles and can put back what was there before. */
function inlineStyles(el: HTMLElement) {
  const saved = new Map<string, string>();
  const restore = (names: Iterable<string>) => {
    for (const name of [...names]) {
      const value = saved.get(name);
      if (value === undefined) continue;
      if (value) el.style.setProperty(name, value);
      else el.style.removeProperty(name);
      saved.delete(name);
    }
  };
  return {
    set(styles: Record<string, string>) {
      for (const [name, value] of Object.entries(styles)) {
        if (!saved.has(name)) saved.set(name, el.style.getPropertyValue(name));
        el.style.setProperty(name, value);
      }
    },
    restore,
    restoreAll: () => restore(saved.keys()),
  };
}

/**
 * Moves `popup` to the browser's top layer when an ancestor would otherwise
 * confine it: a transformed element (a carousel slide, an animated panel) is
 * the containing block of its fixed descendants, so its overflow clips them.
 * Elsewhere the popup keeps its z-index, and stays below modals and toasts.
 */
function escapeContainingBlock(popup: HTMLElement, onChange: () => void): () => void {
  const confined = platform.getOffsetParent?.(popup) instanceof Element;
  if (!confined || typeof popup.showPopover !== "function" || popup.hasAttribute("popover")) return () => {};
  return enterTopLayer(popup, onChange);
}

/**
 * Scrolls `popup` (not the page) to its highlighted item. The component does
 * so when the highlight moves, but the list may only get its height after.
 */
function showHighlighted(popup: HTMLElement) {
  const item = popup.querySelector<HTMLElement>("[data-highlighted]");
  if (!item) return;
  // Not getBoundingClientRect: the enter animation scales the popup
  let top = 0;
  for (let el: Element | null = item; el !== popup; el = (el as HTMLElement).offsetParent) {
    if (!el) return;
    top += (el as HTMLElement).offsetTop;
  }
  const lowest = top + item.offsetHeight - popup.clientHeight;
  if (popup.scrollTop < lowest) popup.scrollTop = lowest;
  else if (popup.scrollTop > top) popup.scrollTop = top;
}

/**
 * Keeps `popup` next to `anchor` until the returned function is called:
 * flips to the other side when there is no room, slides along the anchor to
 * stay in the viewport, and follows scrolling and resizing. The popup is
 * `position: fixed`, so a scrolling ancestor (a table) doesn't clip it. It
 * stays where it is in the DOM: focus order and modal inertness still hold.
 *
 * The gap is the popup's own margin towards the anchor. Sets, for the popup's
 * styles to use, `--prism-anchor-width`, `--prism-available-height` (room left
 * on its side) and `--prism-overflow`: "auto" once the content is taller
 * than that room, "visible" until then, so an arrow may stick out of it.
 */
export function anchorPopup(
  anchor: Element,
  popup: HTMLElement,
  { side = "bottom", align = "start" }: AnchorOptions = {},
): () => void {
  const styles = inlineStyles(popup);
  const margin = popup.ownerDocument.defaultView?.getComputedStyle(popup).getPropertyValue(FACING_MARGIN[side]);
  const gap = Number.parseFloat(margin ?? "") || 0;

  // Before the first (async) measurement too: focusing something in a popup
  // that is still below the fold would scroll the page
  styles.set({
    position: "fixed",
    top: "0",
    left: "0",
    right: "auto",
    bottom: "auto",
    translate: "none",
    "margin-top": "0",
    "margin-right": "0",
    "margin-bottom": "0",
    "margin-left": "0",
    "--prism-anchor-width": `${anchor.getBoundingClientRect().width}px`,
  });

  let stopped = false;
  let room = "";
  const update = async () => {
    const { x, y, placement } = await computePosition(anchor, popup, {
      strategy: "fixed",
      placement: align === "center" ? side : `${side}-${align}`,
      middleware: [
        offset(gap),
        flip({
          padding: VIEWPORT_PADDING,
          crossAxis: false,
          // Above and below can scroll; beside a trigger on a phone there is no room at all
          fallbackAxisSideDirection: side === "left" || side === "right" ? "end" : "none",
        }),
        shift({ padding: VIEWPORT_PADDING, limiter: limitShift() }),
        size({
          padding: VIEWPORT_PADDING,
          apply({ availableHeight, rects }) {
            if (stopped) return;
            const height = Math.max(0, Math.floor(availableHeight));
            const contentHeight = popup.scrollHeight + popup.offsetHeight - popup.clientHeight;
            styles.set({
              "--prism-available-height": `${height}px`,
              "--prism-overflow": contentHeight > height ? "auto" : "visible",
              "--prism-anchor-width": `${rects.reference.width}px`,
            });
          },
        }),
      ],
    });
    if (stopped) return;
    styles.set({ left: `${Math.round(x)}px`, top: `${Math.round(y)}px` });
    const placed = placement.split("-")[0] as AnchorSide;
    if (placed === side) styles.restore(Object.keys({ ...MOTION.top, ...MOTION.left }));
    else styles.set(MOTION[placed]);
    // Only when the room changed: otherwise it would undo the user's scrolling
    const available = popup.style.getPropertyValue("--prism-available-height");
    if (available !== room) showHighlighted(popup);
    room = available;
  };
  const leaveTopLayer = escapeContainingBlock(popup, () => void update());
  const stopUpdates = autoUpdate(anchor, popup, () => void update());

  return () => {
    stopped = true;
    stopUpdates();
    leaveTopLayer();
    styles.restoreAll();
  };
}
