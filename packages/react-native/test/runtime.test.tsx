import { act, cleanup, fireEvent, render, renderHook, screen } from "@testing-library/react";
import { AccessibilityInfo } from "react-native";
import { afterEach, describe, expect, it, vi } from "vitest";

import { PrismProvider, RecipeScope, Slot, useInteraction, type ReducedEffect } from "../src";
import { probeNative, TestSwitch, tokens } from "./fixtures";

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
});

const key = (k: string, mods: { ctrlKey?: boolean } = {}) => ({ nativeEvent: { key: k, ...mods } });

describe("useInteraction", () => {
  it("reports hover and press, and neither while disabled", () => {
    const { result, rerender } = renderHook(({ disabled }) => useInteraction({ disabled }), {
      initialProps: { disabled: false },
    });
    act(() => result.current.handlers.onHoverIn());
    act(() => result.current.handlers.onPressIn());
    expect([...result.current.states].sort()).toEqual(["active", "hover"]);
    rerender({ disabled: true });
    expect([...result.current.states]).toEqual(["disabled"]);
    rerender({ disabled: false });
    act(() => result.current.handlers.onPressOut());
    act(() => result.current.handlers.onHoverOut());
    expect(result.current.states.size).toBe(0);
  });

  it("wires focus-visible to the modality reducer: a click hides the ring, a key brings it back", () => {
    const { result } = renderHook(() => useInteraction());
    const h = () => result.current.handlers;
    act(() => h().onPressIn());
    act(() => h().onFocus());
    act(() => h().onPressOut());
    expect([...result.current.states]).toEqual(["focus"]);
    act(() => h().onKeyDown(key("c", { ctrlKey: true })));
    expect(result.current.states.has("focusVisible")).toBe(false);
    act(() => h().onKeyDown(key("ArrowRight")));
    act(() => h().onKeyUp(key("ArrowRight")));
    expect([...result.current.states].sort()).toEqual(["focus", "focusVisible"]);
    act(() => h().onBlur());
    expect(result.current.states.size).toBe(0);
  });

  it("keeps the same states object while nothing changes, so the cache key stays put", () => {
    const { result, rerender } = renderHook(() => useInteraction());
    const before = result.current.states;
    rerender();
    expect(result.current.states).toBe(before);
  });
});

describe("PrismProvider", () => {
  it.each([
    [true, "translateX(20px)"],
    [false, "translateX(0px)"],
  ])("follows the OS reduced-motion setting (%s) when no override is given", async (reduced, rightAfterToggle) => {
    vi.spyOn(AccessibilityInfo, "isReduceMotionEnabled").mockResolvedValue(reduced);
    render(
      <PrismProvider theme="light">
        <TestSwitch />
      </PrismProvider>,
    );
    await act(async () => undefined);
    fireEvent.click(screen.getByTestId("root"));
    expect(screen.getByTestId("thumb").style.transform).toBe(rightAfterToggle);
  });

  it("re-resolves every slot when the theme changes", () => {
    const { rerender } = render(
      <PrismProvider theme="light" animate={false}>
        <TestSwitch />
      </PrismProvider>,
    );
    const lightBg = screen.getByTestId("thumb").style.backgroundColor;
    rerender(
      <PrismProvider theme="dark" animate={false}>
        <TestSwitch />
      </PrismProvider>,
    );
    expect(screen.getByTestId("thumb").style.backgroundColor).not.toBe(lightBg);
    expect(tokens.themes.dark.bg).not.toBe(tokens.themes.light.bg);
  });

  it("reports each dropped effect once, across instances and re-renders, to an inline callback", () => {
    const effects: ReducedEffect[] = [];
    const ui = () => (
      <PrismProvider theme="light" animate={false} capabilities={{ boxShadow: "drop" }} onReducedEffect={(e) => effects.push(e)}>
        <TestSwitch />
        <TestSwitch />
      </PrismProvider>
    );
    const { rerender } = render(ui());
    for (const root of screen.getAllByTestId("root")) fireEvent.click(root);
    rerender(ui());
    expect(effects.map((e) => `${e.slot}:${e.property}`)).toEqual(["thumb:boxShadow"]);
  });

  it("runs keyframe animations without a report; reports text transitions it can't run", () => {
    const warn = vi.spyOn(console, "warn").mockImplementation(() => undefined);
    render(
      <PrismProvider theme="light">
        <RecipeScope recipe={probeNative} variants={{}} root={new Set()}>
          <Slot name="item" />
          <Slot name="spinner" />
        </RecipeScope>
      </PrismProvider>,
    );
    expect(warn.mock.calls.map((c) => String(c[0]))).toEqual([
      "[prism] web: dropped textTransition on probe item (not rendered faithfully on this platform).",
    ]);
  });

  it("reports keyframe animations a platform override drops, with a warning by default", () => {
    const warn = vi.spyOn(console, "warn").mockImplementation(() => undefined);
    render(
      <PrismProvider theme="light" capabilities={{ animation: "drop" }}>
        <RecipeScope recipe={probeNative} variants={{}} root={new Set()}>
          <Slot name="item" />
          <Slot name="spinner" />
          <Slot name="spinner" />
        </RecipeScope>
      </PrismProvider>,
    );
    expect(warn.mock.calls.map((c) => String(c[0]))).toEqual([
      "[prism] web: dropped textTransition on probe item (not rendered faithfully on this platform).",
      "[prism] web: dropped animation on probe spinner (not rendered faithfully on this platform).",
    ]);
  });
});

describe("text inheritance (A6)", () => {
  it("wraps strings inside fragments too, which a device would otherwise reject", () => {
    render(
      <PrismProvider theme="light" animate={false}>
        <TestSwitch
          label={
            <>
              Wi-Fi {2}
              <>GHz</>
            </>
          }
        />
      </PrismProvider>,
    );
    for (const text of ["Wi-Fi ", "2", "GHz"]) {
      const node = screen.getByText(text, { normalizer: (s) => s, exact: true });
      expect(node.className).toMatch(/css-text/);
      expect(node.style.fontSize).toBe(`${tokens.text.md}px`);
    }
  });
});
