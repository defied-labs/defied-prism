/**
 * The native `:focus-visible` (spike amendment A2), as a pure reducer per
 * focusable element. It replaces the spike's 150 ms timing heuristic:
 *
 * - focus shows a ring unless a pointer press on this element is in flight;
 * - a pointer press (no key held) hides it, as clicking does in browsers;
 * - a key press while focused shows it again (browsers do the same);
 * - keyboard activation fires a press too, but a key is held, so it's not
 *   mistaken for a pointer.
 *
 * Known gaps, from tracking modality per element instead of globally:
 * - a platform that focuses only on release, after the press ended, shows
 *   the ring for a mouse click (no measured target does);
 * - programmatic focus right after a click elsewhere (a dialog focusing its
 *   first control) shows the ring; browsers remember the pointer.
 */

export interface ModalityState {
  focused: boolean;
  focusVisible: boolean;
  /** Keys held on this element */
  keys: ReadonlySet<string>;
  /** A pointer press started here and hasn't ended */
  pointerPress: boolean;
}

export type ModalityEvent =
  | { type: "focus" }
  | { type: "blur" }
  | { type: "keyDown"; key: string; modifier: boolean }
  | { type: "keyUp"; key: string }
  | { type: "pressIn" }
  | { type: "pressOut" };

export const INITIAL_MODALITY: ModalityState = {
  focused: false,
  focusVisible: false,
  keys: new Set(),
  pointerPress: false,
};

const MODIFIERS = new Set(["Alt", "Control", "Meta", "Shift"]);

function without(keys: ReadonlySet<string>, key: string): ReadonlySet<string> {
  const next = new Set(keys);
  next.delete(key);
  return next;
}

export function reduceModality(state: ModalityState, event: ModalityEvent): ModalityState {
  switch (event.type) {
    case "focus":
      return { ...state, focused: true, focusVisible: !state.pointerPress };
    case "blur":
      return { ...state, focused: false, focusVisible: false, keys: new Set() };
    case "keyDown": {
      // Modifiers aren't held as activation keys: Shift+click is still a
      // click, and an Alt lost to Alt+Tab (no keyUp) mustn't block presses
      const isModifier = MODIFIERS.has(event.key);
      const keys = isModifier ? state.keys : new Set(state.keys).add(event.key);
      // A shortcut (Ctrl+C, Alt+Tab) isn't keyboard navigation of this element
      const navigates = !event.modifier && !isModifier;
      return { ...state, keys, focusVisible: state.focused && (navigates || state.focusVisible) };
    }
    case "keyUp":
      return { ...state, keys: without(state.keys, event.key) };
    case "pressIn":
      if (state.keys.size > 0) return state;
      return { ...state, pointerPress: true, focusVisible: false };
    case "pressOut":
      return { ...state, pointerPress: false };
  }
}
