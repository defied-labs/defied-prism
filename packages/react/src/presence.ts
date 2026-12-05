import { useEffect, useLayoutEffect, useState, type RefObject } from "react";
import { measureCollapse, onExitComplete } from "@defied/prism-core";

const useIsomorphicLayoutEffect = typeof document === "undefined" ? useEffect : useLayoutEffect;

/**
 * Keeps an overlay mounted while its exit animation plays. Render the element
 * while `present`, with `data-state={state}`; when `open` turns false the
 * element stays with `data-state="closed"` until the animation its recipe
 * sets for `_closed` ends (immediately when nothing animates).
 */
export function usePresence(
  open: boolean,
  ref: RefObject<HTMLElement | null>,
): { present: boolean; state: "open" | "closed" } {
  const [present, setPresent] = useState(open);
  if (open && !present) setPresent(true);

  useIsomorphicLayoutEffect(() => {
    if (open || !present) return;
    const el = ref.current;
    if (!el) {
      setPresent(false);
      return;
    }
    return onExitComplete(el, () => setPresent(false));
  }, [open, present]);

  return { present: open || present, state: open ? "open" : "closed" };
}

/**
 * Presence for a disclosure that grows open and shrinks shut (`prism-expand`
 * / `prism-collapse` under `_open` / `_closed`). Render the element while
 * `present`, with `data-state={state}`. `state` stays undefined until `open`
 * first changes, so content that starts open (or is server-rendered open)
 * doesn't animate in on load.
 */
export function useCollapse(
  open: boolean,
  ref: RefObject<HTMLElement | null>,
): { present: boolean; state: "open" | "closed" | undefined } {
  const [initial] = useState(open);
  const [changed, setChanged] = useState(false);
  if (!changed && open !== initial) setChanged(true);

  // Declared before usePresence, so the height is set before its exit wait starts
  // biome-ignore lint/correctness/useExhaustiveDependencies: re-measure on every open change; `ref` is stable
  useIsomorphicLayoutEffect(() => {
    if (changed && ref.current) measureCollapse(ref.current);
  }, [open, changed]);

  const { present, state } = usePresence(open, ref);
  return { present, state: changed ? state : undefined };
}
