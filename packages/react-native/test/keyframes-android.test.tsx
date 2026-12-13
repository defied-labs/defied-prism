/**
 * The native keyframe path end to end, through Slot, with the platform set
 * to Android. react-native-web has no native module, so it runs the native
 * configs on its JS fallback, which plays a native loop's timing once (it
 * ignores `iterations`). What this proves is the first period through the
 * time track and the phase, the loop's shape, and which slots ask for the
 * native driver; the repetition itself is the device check (spike 0002, G1).
 */
import { act, cleanup, render, screen } from "@testing-library/react";
import type { NativeRecipe } from "@defied/prism-core/styles";
import { lowerRecipeNative, type Recipe } from "@defied/prism-style-engine";
import { Animated } from "react-native";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("react-native-web", async (original) => {
  const rnw = (await original()) as Record<string, unknown>;
  return { ...rnw, Platform: { ...(rnw.Platform as object), OS: "android" } };
});

import { PrismProvider, RecipeScope, Slot } from "../src";

const ms = (n: number) => `${n}ms`;
const probe = (dot: Record<string, unknown>): NativeRecipe =>
  lowerRecipeNative({ name: "probe", format: 2, base: { display: "flex" }, slots: { dot: { width: "10px", height: "10px", ...dot } } } as unknown as Recipe);
const animation = (keyframes: string, over: Record<string, unknown> = {}) => ({ keyframes, duration: ms(1000), easing: "linear", ...over });

function Probe({ recipe, self }: { recipe: NativeRecipe; self?: Set<string> }) {
  return (
    <PrismProvider theme="light" reducedMotion={false}>
      <RecipeScope recipe={recipe} variants={{}} root={new Set()}>
        <Slot name="dot" testID="dot" self={self} />
      </RecipeScope>
    </PrismProvider>
  );
}

const dot = () => screen.getByTestId("dot").style;
const degrees = () => Number(/rotate\((-?[\d.]+)deg\)/.exec(dot().transform)?.[1] ?? Number.NaN);
const opacity = () => Number(dot().opacity);
const advance = (n: number) => act(() => void vi.advanceTimersByTime(n));
/** Angle distance on the circle, so 359.9deg and 0deg are close */
const around = (a: number, b: number) => Math.min(Math.abs(a - b) % 360, 360 - (Math.abs(a - b) % 360));

beforeEach(() => {
  vi.useFakeTimers();
  // react-native-web warns once that the native module is missing
  vi.spyOn(console, "warn").mockImplementation(() => {});
});
afterEach(() => {
  cleanup();
  vi.useRealTimers();
  vi.restoreAllMocks();
});

describe("keyframes on the native driver (Android, via react-native-web's fallback)", () => {
  it("asks for the native driver on a slot without box transitions, and not on one with them", () => {
    const timing = vi.spyOn(Animated, "timing");
    const drivers = () => new Set(timing.mock.calls.map((c) => c[1].useNativeDriver));
    render(<Probe recipe={probe({ animation: [animation("spin", { iterations: "infinite" })] })} />);
    expect(drivers()).toEqual(new Set([true]));
    cleanup();
    timing.mockClear();
    const fading = { property: "backgroundColor", duration: ms(200), easing: "linear" };
    render(<Probe recipe={probe({ animation: [animation("spin", { iterations: "infinite" })], _hover: { transition: [fading], background: "#ff0000" } })} />);
    expect(drivers()).toEqual(new Set([false]));
  });

  it("plays an endless run as one native loop of whole periods (about 10 s), started at once", () => {
    const timing = vi.spyOn(Animated, "timing");
    const loop = vi.spyOn(Animated, "loop");
    render(<Probe recipe={probe({ animation: [animation("spin", { iterations: "infinite" })] })} />);
    render(<Probe recipe={probe({ animation: [animation("pulse", { iterations: "infinite", direction: "alternate" })] })} />);
    // No timing to a segment's end or jump first: the loop is all there is. The
    // spin's period is 1 s (10 per loop), the alternating pulse's 2 s (5 per loop)
    expect(timing.mock.calls.map((c) => [c[1].toValue, c[1].duration, c[1].useNativeDriver])).toEqual([
      [10, 10000, true],
      [10, 10000, true],
    ]);
    expect(loop.mock.calls.map((c) => c[1])).toEqual([{ iterations: -1 }, { iterations: -1 }]);
  });

  it("turns an endless spin through its first period", () => {
    render(<Probe recipe={probe({ animation: [animation("spin", { iterations: "infinite" })] })} />);
    for (let t = 125; t < 1000; t += 125) {
      advance(125);
      expect(around(degrees(), (t / 1000) * 360), `${t} ms`).toBeLessThan(8);
    }
  });

  it("turns a reversed spin backward, from its first frame", () => {
    render(<Probe recipe={probe({ animation: [animation("spin", { iterations: "infinite", direction: "reverse" })] })} />);
    for (let t = 125; t < 1000; t += 125) {
      advance(125);
      expect(around(degrees(), 360 - (t / 1000) * 360), `${t} ms`).toBeLessThan(8);
    }
  });

  it("pulses back and forth when alternating, as the JS driver's progress does", () => {
    // pulse: opacity 1 -> 0.5 at half -> 1; alternate plays iteration 2 backward (same curve, mirrored)
    render(<Probe recipe={probe({ opacity: "1", animation: [animation("pulse", { iterations: "infinite", direction: "alternate" })] })} />);
    const expected = (t: number) => {
      const into = (t % 1000) / 1000;
      const p = Math.floor(t / 1000) % 2 === 1 ? 1 - into : into;
      return 1 - 0.5 * (p <= 0.5 ? p / 0.5 : (1 - p) / 0.5);
    };
    // One period is both iterations: forward, then back
    for (let t = 125; t < 2000; t += 125) {
      advance(125);
      expect(opacity(), `${t} ms`).toBeCloseTo(expected(t), 1);
    }
  });

  it("resumes where its timeline is when a run restarts, instead of from the start", () => {
    // The fade isn't in effect during its delay (no backwards fill): its delay
    // ending attaches it, which restarts every run
    const recipe = probe({
      animation: [animation("spin", { iterations: "infinite" }), animation("fade-in", { duration: ms(200), delay: ms(300), fill: "forwards" })],
    });
    const timing = vi.spyOn(Animated, "timing");
    render(<Probe recipe={recipe} />);
    advance(250);
    const started = timing.mock.calls.length;
    advance(100);
    // The restart happened: the spin's loop timing was built again
    expect(timing.mock.calls.slice(started).some((c) => c[1].toValue === 10 && c[1].duration === 10000)).toBe(true);
    // From the start again it would be about 18deg
    expect(around(degrees(), 126)).toBeLessThan(8);
    advance(400);
    expect(around(degrees(), 270)).toBeLessThan(8);
  });

  it("waits out a delay on its first frame when filling backwards, then turns", () => {
    render(<Probe recipe={probe({ animation: [animation("spin", { iterations: "infinite", delay: ms(500), fill: "backwards" })] })} />);
    advance(400);
    expect(around(degrees(), 0)).toBeLessThan(2);
    advance(350);
    expect(around(degrees(), 90)).toBeLessThan(8);
  });

  it("doesn't restart when a state brings a transition: the slot never switches drivers", () => {
    const fading = { property: "backgroundColor", duration: ms(200), easing: "linear" };
    const recipe = probe({ animation: [animation("spin", { iterations: "infinite" })], _hover: { transition: [fading], background: "#ff0000" } });
    const view = render(<Probe recipe={recipe} />);
    advance(500);
    view.rerender(<Probe recipe={recipe} self={new Set(["hover"])} />);
    advance(16);
    expect(around(degrees(), 186)).toBeLessThan(8);
  });

  it("keeps turning when the wall clock steps back: the timeline runs on a monotonic clock", () => {
    const fading = { property: "color", duration: ms(200), easing: "linear" };
    const recipe = probe({ animation: [animation("spin", { iterations: "infinite" })], _hover: { transition: [fading], color: "#ff0000" } });
    const view = render(<Probe recipe={recipe} />);
    advance(250);
    vi.setSystemTime(Date.now() - 2000);
    view.rerender(<Probe recipe={recipe} self={new Set(["hover"])} />);
    advance(250);
    expect(around(degrees(), 180)).toBeLessThan(8);
  });

  it("runs no loop for an endless run nothing shows: a later animation owns the transform", () => {
    const loop = vi.spyOn(Animated, "loop");
    render(<Probe recipe={probe({ animation: [animation("spin", { iterations: "infinite" }), animation("countdown", { iterations: "infinite" })] })} />);
    expect(loop).toHaveBeenCalledTimes(1);
    expect(dot().transform).toMatch(/scaleX/);
  });
});
