/**
 * The pure parts of the native keyframe path (keyframe-loop.ts): the timing
 * function baked into sampled points (the native driver ignores
 * interpolate's easing), the time track an endless native loop plays, and
 * which slots may use the native driver. keyframes-android.test.tsx runs
 * the path through react-native-web's JS fallback; the native loop itself
 * is checked on a device (plan/adr/spikes/0002-button-rn.md).
 */
import { Easing } from "react-native";
import { afterEach, describe, expect, it, vi } from "vitest";

import { lowerRecipeNative, type Recipe } from "@defied/prism-style-engine";

import { bakeEasing, type KeyframeTrack, loopsNatively, loopTimeAt, loopTrack, nativeKeyframesFor, now, periodsPerLoop, waitUntil } from "../src/keyframe-loop";
import { tokens } from "./fixtures";

type Bezier = [number, number, number, number];
/** The tokens, CSS ease-in (one linear half) and an overshoot (y outside 0..1) */
const EASINGS: [string, Bezier][] = [
  ...Object.entries(tokens.easing as Record<string, Bezier>),
  ["ease-in", [0.42, 0, 1, 1]],
  ["back-out", [0.34, 1.56, 0.64, 1]],
];

/** Linear interpolation through a track's points, as the native driver paints it */
function paint(track: KeyframeTrack, x: number): number {
  const k = track.inputRange.findIndex((p, i) => i > 0 && p >= x && x >= (track.inputRange[i - 1] as number));
  const [x0, x1] = [track.inputRange[k - 1] as number, track.inputRange[k] as number];
  const [y0, y1] = [track.outputRange[k - 1], track.outputRange[k]].map((v) => Number.parseFloat(String(v))) as [number, number];
  return x1 === x0 ? y1 : y0 + ((y1 - y0) * (x - x0)) / (x1 - x0);
}

const opacity: KeyframeTrack = { key: "opacity", inputRange: [-1, 0, 0.5, 1], outputRange: [1, 0, 1, 0.2] };

describe("bakeEasing", () => {
  it("has easing tokens to check against", () => {
    expect(EASINGS.length).toBeGreaterThan(1);
  });

  it.each(EASINGS)("paints %s within 0.5%% of the eased curve, linearly interpolated", (_name, easing) => {
    const baked = bakeEasing(opacity, easing);
    const ease = Easing.bezier(...easing);
    for (let x = 0; x <= 1; x += 1 / 997) {
      // The curve CSS applies per segment, with the segment's local progress
      const [x0, x1, y0, y1] = x <= 0.5 ? [0, 0.5, 0, 1] : [0.5, 1, 1, 0.2];
      const expected = y0 + (y1 - y0) * ease((x - x0) / (x1 - x0));
      expect(Math.abs(paint(baked, x) - expected)).toBeLessThan(0.005);
    }
  });

  it.each(EASINGS)("bakes %s into a bounded number of points: denser where it bends, never 2^depth everywhere", (_name, easing) => {
    const points = bakeEasing({ key: "opacity", inputRange: [-1, 0, 1], outputRange: [1, 0, 1] }, easing).inputRange.length;
    expect(points).toBeGreaterThan(8);
    expect(points).toBeLessThan(80);
  });

  it("keeps every frame, the jump from the element's own value, and a rising input range", () => {
    const baked = bakeEasing(opacity, [0.4, 0, 0.2, 1]);
    expect(baked.inputRange.slice(0, 2)).toEqual([-1, 0]);
    expect(baked.outputRange.slice(0, 2)).toEqual([1, 0]);
    for (const [x, y] of [[0.5, 1], [1, 0.2]] as const) expect(baked.outputRange[baked.inputRange.indexOf(x)]).toBe(y);
    expect(baked.inputRange.every((x, i) => i === 0 || x > (baked.inputRange[i - 1] as number))).toBe(true);
    // Not the eased curve's points if nothing was baked
    expect(baked.inputRange.length).toBeGreaterThan(opacity.inputRange.length);
  });

  it("leaves a linear track alone, and a zero-length step a step", () => {
    expect(bakeEasing(opacity, [0, 0, 1, 1])).toBe(opacity);
    expect(bakeEasing(opacity, [0.25, 0.25, 0.75, 0.75])).toBe(opacity);
    const step: KeyframeTrack = { key: "opacity", inputRange: [-1, 0, 0.5, 0.5, 1], outputRange: [1, 0, 0, 1, 1] };
    const baked = bakeEasing(step, [0.4, 0, 0.2, 1]);
    const at = baked.inputRange.indexOf(0.5);
    expect([baked.inputRange[at + 1], baked.outputRange[at], baked.outputRange[at + 1]]).toEqual([0.5, 0, 1]);
  });

  it("bakes angles as angles, so rotate still converts on the native side", () => {
    const rotate: KeyframeTrack = { key: "transform.0.rotate", inputRange: [-1, 0, 1], outputRange: ["0deg", "0deg", "360deg"] };
    const baked = bakeEasing(rotate, [0.4, 0, 0.2, 1]);
    expect(baked.outputRange.every((v) => typeof v === "string" && /^-?\d*\.?\d+(e-?\d+)?deg$/.test(v))).toBe(true);
    expect(paint(baked, 0.5)).toBeCloseTo(360 * Easing.bezier(0.4, 0, 0.2, 1)(0.5), 0);
  });
});

describe("loopsNatively", () => {
  it("loops every endless run on the native driver, alternating ones too", () => {
    for (const direction of ["normal", "reverse", "alternate", "alternate-reverse"] as const) {
      expect(loopsNatively({ iterations: "infinite", duration: 1000, direction } as never, true), direction).toBe(true);
    }
  });

  it("not off the native driver", () => {
    expect(loopsNatively({ iterations: "infinite", duration: 1000 }, false)).toBe(false);
  });

  it("not a run that ends", () => {
    expect(loopsNatively({ iterations: 3, duration: 1000 }, true)).toBe(false);
  });

  it("not a run that takes no time", () => {
    expect(loopsNatively({ iterations: "infinite", duration: 0 }, true)).toBe(false);
  });
});

describe("loopTrack: an iteration's frames as time, in its direction", () => {
  const fade: KeyframeTrack = { key: "opacity", inputRange: [-1, 0, 0.25, 1], outputRange: [1, 0, 0.8, 1] };
  // The progress the driver would show `time` iterations in, for comparison
  const progress = (direction: string, time: number) => {
    const i = Math.min(Math.floor(time), 1);
    const back = direction === "reverse" || (direction === "alternate" && i === 1) || (direction === "alternate-reverse" && i === 0);
    return back ? 1 - (time - i) : time - i;
  };

  it.each(["normal", "reverse", "alternate", "alternate-reverse"] as const)("paints what the progress driver does: %s", (direction) => {
    const timed = loopTrack(fade, direction);
    expect([timed.inputRange[0], timed.outputRange[0]]).toEqual([-1, 1]);
    const period = direction.startsWith("alternate") ? 2 : 1;
    expect(timed.inputRange.at(-1)).toBe(period);
    for (let time = 0; time < period; time += 1 / 97) {
      expect(paint(timed, time), `${direction} @${time}`).toBeCloseTo(paint(fade, progress(direction, time)), 6);
    }
  });

  it("keeps the input range rising", () => {
    const timed = loopTrack(fade, "alternate-reverse");
    expect(timed.inputRange.every((x, i) => i === 0 || x >= (timed.inputRange[i - 1] as number))).toBe(true);
  });
});

describe("loopTimeAt", () => {
  const spin = { duration: 1000, delay: 200, direction: "normal" as const };

  it("is 0 until the delay ends, then the time into the period", () => {
    expect(loopTimeAt(spin, 0)).toBe(0);
    expect(loopTimeAt(spin, 199)).toBe(0);
    expect(loopTimeAt(spin, 450)).toBeCloseTo(0.25);
    expect(loopTimeAt(spin, 3450)).toBeCloseTo(0.25);
  });

  it("counts two iterations per period when alternating", () => {
    expect(loopTimeAt({ ...spin, direction: "alternate" }, 1450)).toBeCloseTo(1.25);
    expect(loopTimeAt({ ...spin, direction: "alternate" }, 2450)).toBeCloseTo(0.25);
  });
});

describe("nativeKeyframesFor", () => {
  const recipe = (dot: Record<string, unknown>) =>
    lowerRecipeNative({ name: "probe", format: 2, base: { display: "flex" }, slots: { dot: { width: "10px", ...dot } } } as unknown as Recipe);
  const spin = { animation: [{ keyframes: "spin", duration: "1000ms", easing: "linear", iterations: "infinite" }] };
  const fade = { property: "backgroundColor", duration: "200ms", easing: "linear" };

  it("only on Android and iOS", () => {
    const r = recipe(spin);
    expect(["android", "ios", "windows", "macos", "web"].map((os) => nativeKeyframesFor(os, r, "dot"))).toEqual([true, true, false, false, false]);
  });

  it("not on a slot that transitions a box property in any state, not just the current one", () => {
    expect(nativeKeyframesFor("android", recipe({ ...spin, transition: [fade] }), "dot")).toBe(false);
    expect(nativeKeyframesFor("android", recipe({ ...spin, _hover: { transition: [fade], background: "#ff0000" } }), "dot")).toBe(false);
  });

  it("but on one whose only transitions are text, which run in PrismText, or whose sibling transitions", () => {
    expect(nativeKeyframesFor("android", recipe({ ...spin, transition: [{ ...fade, property: "color" }] }), "dot")).toBe(true);
    expect(nativeKeyframesFor("android", recipe({ ...spin }), "root")).toBe(true);
  });
});

describe("periodsPerLoop", () => {
  it("makes one native iteration about 10 s of whole periods, at least one", () => {
    expect(periodsPerLoop({ duration: 700, direction: "normal" })).toBe(15);
    expect(periodsPerLoop({ duration: 1000, direction: "alternate" })).toBe(5);
    expect(periodsPerLoop({ duration: 3, direction: "normal" })).toBe(3334);
    expect(periodsPerLoop({ duration: 60_000, direction: "normal" })).toBe(1);
  });
});

describe("waitUntil", () => {
  afterEach(() => {
    vi.useRealTimers();
    vi.restoreAllMocks();
  });

  it("re-arms when its timer fires before the clock reaches the deadline", () => {
    vi.useFakeTimers();
    const real = performance.now.bind(performance);
    let lag = 0;
    vi.spyOn(performance, "now").mockImplementation(() => real() - lag);
    const fn = vi.fn();
    waitUntil(now() + 100, fn);
    lag = 5;
    vi.advanceTimersByTime(100);
    expect(fn).not.toHaveBeenCalled();
    vi.advanceTimersByTime(5);
    expect(fn).toHaveBeenCalledTimes(1);
  });

  it("cancels", () => {
    vi.useFakeTimers();
    const fn = vi.fn();
    waitUntil(now() + 100, fn)();
    vi.advanceTimersByTime(200);
    expect(fn).not.toHaveBeenCalled();
  });
});

describe("nativeKeyframesFor memo", () => {
  it("keeps a part named '' apart from the slot itself", () => {
    const r = lowerRecipeNative({
      name: "probe",
      format: 2,
      base: { display: "flex", transition: [{ property: "backgroundColor", duration: "200ms", easing: "linear" }] },
    } as unknown as Recipe);
    expect(nativeKeyframesFor("android", r, "root", "")).toBe(true);
    expect(nativeKeyframesFor("android", r, "root")).toBe(false);
  });
});
