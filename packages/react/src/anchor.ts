import { useEffect, useLayoutEffect, type RefObject } from "react";
import { anchorPopup, type AnchorOptions } from "@defied/prism-core";

const useIsomorphicLayoutEffect = typeof document === "undefined" ? useEffect : useLayoutEffect;

export interface UseAnchorOptions extends AnchorOptions {
  /** `data-slot` of the element around the popup that it is positioned against. */
  root: string;
}

/**
 * Keeps a popup next to its component's root while `present`: in the
 * viewport, and not clipped by scrolling ancestors. The recipe's own
 * position is what shows until then (server-rendered, open by default).
 */
export function useAnchor(
  present: boolean,
  ref: RefObject<HTMLElement | null>,
  { root, side, align }: UseAnchorOptions,
): void {
  useIsomorphicLayoutEffect(() => {
    const popup = ref.current;
    // Found through the DOM: a parent's ref isn't set yet when this first runs
    const anchor = popup?.closest(`[data-slot="${root}"]`);
    if (!present || !popup || !anchor) return;
    return anchorPopup(anchor, popup, { side, align });
  }, [present, ref, root, side, align]);
}
