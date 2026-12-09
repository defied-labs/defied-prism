import { describe, expect, it } from "vitest";

import { INITIAL_MODALITY, reduceModality, type ModalityEvent, type ModalityState } from "../src/modality";

const run = (...events: ModalityEvent[]): ModalityState => events.reduce(reduceModality, INITIAL_MODALITY);
const key = (k: string, modifier = false): ModalityEvent[] => [
  { type: "keyDown", key: k, modifier },
  { type: "keyUp", key: k },
];

describe("focus-visible modality (A2)", () => {
  it("shows the ring for focus with no pointer press (Tab, programmatic)", () => {
    expect(run({ type: "focus" }).focusVisible).toBe(true);
  });

  it("hides it for focus that a pointer press brought, either order", () => {
    expect(run({ type: "pressIn" }, { type: "focus" }).focusVisible).toBe(false);
    expect(run({ type: "focus" }, { type: "pressIn" }).focusVisible).toBe(false);
  });

  it("keeps it through keyboard activation, which also fires a press (the spike's first bug)", () => {
    const s = run({ type: "focus" }, { type: "keyDown", key: " ", modifier: false }, { type: "pressIn" }, { type: "pressOut" });
    expect(s.focusVisible).toBe(true);
  });

  it("brings it back on a key press after a click, as browsers do", () => {
    const clicked = run({ type: "pressIn" }, { type: "focus" }, { type: "pressOut" });
    expect(clicked.focusVisible).toBe(false);
    expect(run({ type: "pressIn" }, { type: "focus" }, { type: "pressOut" }, ...key("ArrowRight")).focusVisible).toBe(true);
  });

  it("ignores modifier keys and shortcuts", () => {
    const clicked: ModalityEvent[] = [{ type: "pressIn" }, { type: "focus" }, { type: "pressOut" }];
    expect(run(...clicked, ...key("Shift")).focusVisible).toBe(false);
    expect(run(...clicked, ...key("c", true)).focusVisible).toBe(false);
  });

  it("doesn't show a ring for keys pressed while unfocused", () => {
    expect(run(...key("Tab")).focusVisible).toBe(false);
  });

  it("clears everything on blur, so a later Tab focus shows the ring again", () => {
    const s = run({ type: "pressIn" }, { type: "focus" }, { type: "pressOut" }, { type: "blur" });
    expect(s).toMatchObject({ focused: false, focusVisible: false, pointerPress: false });
    expect(reduceModality(s, { type: "focus" }).focusVisible).toBe(true);
  });

  it("treats a press only as pointer while no key is held, and releases keys", () => {
    const held = run({ type: "keyDown", key: "Enter", modifier: false });
    expect(reduceModality(held, { type: "pressIn" })).toBe(held);
    expect(reduceModality(held, { type: "keyUp", key: "Enter" }).keys.size).toBe(0);
  });

  it("doesn't hold modifiers as activation keys: Shift+click is a click, a lost Alt doesn't block presses", () => {
    const shift = run({ type: "focus" }, { type: "keyDown", key: "Shift", modifier: false });
    expect(reduceModality(shift, { type: "pressIn" }).focusVisible).toBe(false);
    const altLost = run({ type: "keyDown", key: "Alt", modifier: false });
    expect(reduceModality(altLost, { type: "pressIn" }).pointerPress).toBe(true);
  });

  it("never mutates the previous state", () => {
    const before = run({ type: "focus" });
    const keys = before.keys;
    reduceModality(before, { type: "keyDown", key: "a", modifier: false });
    expect(before.keys).toBe(keys);
    expect(keys.size).toBe(0);
  });
});
