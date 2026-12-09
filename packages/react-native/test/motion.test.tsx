import { act, cleanup, fireEvent, render, screen } from "@testing-library/react";
import { StrictMode } from "react";
import { Easing } from "react-native";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { PrismProvider } from "../src";
import { TestSwitch, tokens } from "./fixtures";

const light = tokens.themes.light;
const fast = tokens.duration.fast;

function channels(color: string): number[] {
  if (color.startsWith("#")) return [1, 3, 5].map((i) => Number.parseInt(color.slice(i, i + 2), 16));
  return /rgba?\(([^)]+)\)/.exec(color)![1]!.split(",").slice(0, 3).map((p) => Math.round(Number(p)));
}

const trackColor = () => channels(screen.getByTestId("track").style.backgroundColor);
const thumbX = () => screen.getByTestId("thumb").style.transform;
const toggle = () => fireEvent.click(screen.getByTestId("root"));
const advance = (ms: number) => act(() => void vi.advanceTimersByTime(ms));

// react-native-web reports reduced motion when matchMedia is missing (jsdom),
// so tests that expect motion turn it off explicitly
beforeEach(() => void vi.useFakeTimers());
afterEach(() => {
  cleanup();
  vi.useRealTimers();
});

describe("transition driver (A4)", () => {
  it("starts from the old value and ends at the new one: no flash, no backwards run", () => {
    render(
      <PrismProvider theme="light" reducedMotion={false}>
        <TestSwitch />
      </PrismProvider>,
    );
    toggle();
    expect(trackColor()).toEqual(channels(light["border-strong"]));
    expect(thumbX()).toBe("translateX(0px)");
    advance(fast * 4);
    expect(trackColor()).toEqual(channels(light.primary));
    expect(thumbX()).toBe("translateX(20px)");
  });

  it("follows the token duration and easing curve", () => {
    render(
      <PrismProvider theme="light" reducedMotion={false}>
        <TestSwitch />
      </PrismProvider>,
    );
    toggle();
    advance(fast / 2);
    const x = Number(/translateX\((.+)px\)/.exec(thumbX())![1]);
    // Frames land every 16 ms: the last one painted is up to a frame before half-way
    const eased = Easing.bezier(...tokens.easing.standard);
    expect(x).toBeGreaterThanOrEqual(20 * eased((fast / 2 - 16) / fast) - 0.01);
    expect(x).toBeLessThanOrEqual(20 * eased(0.5) + 0.01);
    expect(x).toBeGreaterThan(20 * 0.5); // not linear
    advance(fast / 2 - 20);
    expect(thumbX()).not.toBe("translateX(20px)");
    advance(40);
    expect(thumbX()).toBe("translateX(20px)");
  });

  it("doesn't animate on mount, even in a moving state", () => {
    render(
      <PrismProvider theme="light" reducedMotion={false}>
        <TestSwitch defaultChecked />
      </PrismProvider>,
    );
    expect(thumbX()).toBe("translateX(20px)");
    expect(trackColor()).toEqual(channels(light.primary));
  });

  it("doesn't replay a transform from identity after a StrictMode remount", () => {
    const ui = (n: number) => (
      <StrictMode>
        <PrismProvider theme="light" reducedMotion={false}>
          <TestSwitch defaultChecked label={String(n)} />
        </PrismProvider>
      </StrictMode>
    );
    const { rerender } = render(ui(1));
    rerender(ui(2));
    expect(thumbX()).toBe("translateX(20px)");
    advance(20);
    expect(thumbX()).toBe("translateX(20px)");
  });

  it("doesn't replay a transform when the driver is switched back on", () => {
    const ui = (animate: boolean) => (
      <PrismProvider theme="light" reducedMotion={false} animate={animate}>
        <TestSwitch defaultChecked />
      </PrismProvider>
    );
    const { rerender } = render(ui(false));
    rerender(ui(true));
    advance(20);
    expect(thumbX()).toBe("translateX(20px)");
  });

  it("retargets an interrupted transition from the value on screen, not the old target", () => {
    render(
      <PrismProvider theme="light" reducedMotion={false}>
        <TestSwitch />
      </PrismProvider>,
    );
    toggle();
    advance(fast / 2);
    const mid = Number(/translateX\((.+)px\)/.exec(thumbX())![1]);
    toggle();
    const after = Number(/translateX\((.+)px\)/.exec(thumbX())![1]);
    expect(after).toBeCloseTo(mid, 0);
    advance(fast * 4);
    expect(thumbX()).toBe("translateX(0px)");
    expect(trackColor()).toEqual(channels(light["border-strong"]));
  });

  it("snaps under reduced motion, which arrives as zero durations", () => {
    render(
      <PrismProvider theme="light" reducedMotion>
        <TestSwitch />
      </PrismProvider>,
    );
    toggle();
    expect(trackColor()).toEqual(channels(light.primary));
    expect(thumbX()).toBe("translateX(20px)");
  });

  it("snaps with the driver off (animate=false)", () => {
    render(
      <PrismProvider theme="light" animate={false}>
        <TestSwitch />
      </PrismProvider>,
    );
    toggle();
    expect(trackColor()).toEqual(channels(light.primary));
  });
});
