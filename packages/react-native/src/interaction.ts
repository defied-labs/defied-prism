/**
 * Interaction states for a pressable element (ADR D3 native sources):
 * hover, active, focus, focusVisible and disabled. focusVisible comes from
 * the modality reducer, not from timing (A2).
 */
import { useMemo, useReducer, useState } from "react";

import { INITIAL_MODALITY, reduceModality } from "./modality";

/** The key event fields read; RN Windows/macOS and react-native-web agree on them. */
type KeyEventLike = Pick<import("./slot").SlotKeyEvent, "nativeEvent">;

export interface InteractionHandlers {
  onHoverIn: () => void;
  onHoverOut: () => void;
  onPressIn: () => void;
  onPressOut: () => void;
  onFocus: () => void;
  onBlur: () => void;
  onKeyDown: (e: KeyEventLike) => void;
  onKeyUp: (e: KeyEventLike) => void;
}

export interface Interaction {
  /** Stable while the states don't change */
  states: ReadonlySet<string>;
  handlers: InteractionHandlers;
}

/**
 * Calls the runtime's handler and the user's, in that order, for every
 * interaction event: a template spreads the result, so a consumer's
 * onFocus or onPressIn still runs.
 */
export function composeHandlers(
  own: InteractionHandlers,
  user: Partial<Record<keyof InteractionHandlers, ((...args: never[]) => unknown) | null | undefined>>,
): InteractionHandlers {
  const out = { ...own };
  for (const key of Object.keys(own) as (keyof InteractionHandlers)[]) {
    const theirs = user[key] as ((...args: unknown[]) => unknown) | null | undefined;
    if (!theirs) continue;
    const mine = own[key] as (...args: unknown[]) => void;
    out[key] = ((...args: unknown[]) => {
      mine(...args);
      theirs(...args);
    }) as never;
  }
  return out;
}

export function useInteraction({ disabled = false }: { disabled?: boolean } = {}): Interaction {
  const [hover, setHover] = useState(false);
  const [active, setActive] = useState(false);
  const [modality, dispatch] = useReducer(reduceModality, INITIAL_MODALITY);

  const handlers = useMemo<InteractionHandlers>(
    () => ({
      onHoverIn: () => setHover(true),
      onHoverOut: () => setHover(false),
      onPressIn: () => {
        setActive(true);
        dispatch({ type: "pressIn" });
      },
      onPressOut: () => {
        setActive(false);
        dispatch({ type: "pressOut" });
      },
      onFocus: () => dispatch({ type: "focus" }),
      onBlur: () => dispatch({ type: "blur" }),
      onKeyDown: ({ nativeEvent: e }) =>
        dispatch({ type: "keyDown", key: e.key, modifier: Boolean(e.altKey || e.ctrlKey || e.metaKey) }),
      onKeyUp: ({ nativeEvent: e }) => dispatch({ type: "keyUp", key: e.key }),
    }),
    [],
  );

  const { focused, focusVisible } = modality;
  const states = useMemo(() => {
    const s = new Set<string>();
    if (disabled) s.add("disabled");
    else {
      if (hover) s.add("hover");
      if (active) s.add("active");
    }
    // A disabled web control can't hold focus; don't paint a ring on one
    if (focused && !disabled) s.add("focus");
    if (focused && focusVisible && !disabled) s.add("focusVisible");
    return s as ReadonlySet<string>;
  }, [disabled, hover, active, focused, focusVisible]);

  return { states, handlers };
}
