import { act, cleanup, render, screen } from "@testing-library/react";
import { StrictMode } from "react";
import type { NativeRecipe } from "@defied/prism-core/styles";
import type { ResolvedAnimation } from "@defied/prism-core";
import { lowerRecipeNative, type Recipe } from "@defied/prism-style-engine";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { PrismProvider, RecipeScope, Slot } from "../src";
import { endProgress, phaseAt, planKeyframes, progressAt, segmentAt } from "../src/keyframes";
import { tokens } from "./fixtures";

const spin = (over: Partial<ResolvedAnimation> = {}): ResolvedAnimation => ({
  keyframes: tokens.keyframes.spin,
  duration: 700,
  easing: [0, 0, 1, 1],
  delay: 0,
  iterations: "infinite",
  direction: "normal",
  fill: "none",
  ...over,
});

const tracks = (a: ResolvedAnimation, style: Record<string, unknown>) => planKeyframes(a, style).tracks;

describe("planKeyframes", () => {
  it("fills a missing first or last frame with the element's own value, as CSS does", () => {
    expect(planKeyframes(spin(), {})).toEqual({
      tracks: [{ key: "transform.0.rotate", inputRange: [-1, 0, 1], outputRange: ["0deg", "0deg", "360deg"] }],
      dropped: [],
    });
    const fadeIn = spin({ keyframes: [{ offset: 0, opacity: 0 }] });
    expect(tracks(fadeIn, { opacity: 0.5 })).toEqual([{ key: "opacity", inputRange: [-1, 0, 1], outputRange: [0.5, 0, 0.5] }]);
    expect(tracks(fadeIn, {})[0]!.outputRange).toEqual([1, 0, 1]);
  });

  it("keeps middle frames and the element's own transform op as the base", () => {
    const pulse = spin({ keyframes: [{ offset: 0.5, transform: [{ scale: 1.1 }] }] });
    expect(tracks(pulse, { transform: [{ scale: 0.9 }] })).toEqual([
      { key: "transform.0.scale", inputRange: [-1, 0, 0.5, 1], outputRange: [0.9, 0.9, 1.1, 0.9] },
    ]);
  });

  it.each([
    ["translateX", 10, 0],
    ["translateY", -4, 0],
    ["scale", 2, 1],
    ["rotate", "90deg", "0deg"],
  ] as const)("interpolates %s from its identity when the element has no transform", (fn, value, identity) => {
    const one = spin({ keyframes: [{ offset: 0.5, transform: [{ [fn]: value }] as never }] });
    expect(tracks(one, {})[0]!.outputRange).toEqual([identity, identity, value, identity]);
  });

  it("sorts frames by offset", () => {
    const unsorted = spin({ keyframes: [{ offset: 1, opacity: 1 }, { offset: 0, opacity: 0 }, { offset: 0.25, opacity: 0.8 }] });
    expect(tracks(unsorted, {})).toEqual([{ key: "opacity", inputRange: [-1, 0, 0.25, 1], outputRange: [1, 0, 0.8, 1] }]);
  });

  it("pads lists of different lengths with the identity and keeps each op its own object", () => {
    // Own [translateX 4, scale 2] to [rotate]: CSS can't pair rotate with translateX
    const mismatched = spin({ keyframes: [{ offset: 1, transform: [{ rotate: "90deg" }] }] });
    expect(planKeyframes(mismatched, { transform: [{ translateX: 4 }, { scale: 2 }] }).tracks).toEqual([]);
    // Own [translateX 4, scale 2] to [translateX 10]: scale pads to its identity
    const slide = spin({ keyframes: [{ offset: 1, transform: [{ translateX: 10 }] }] });
    expect(tracks(slide, { transform: [{ translateX: 4 }, { scale: 2 }] })).toEqual([
      { key: "transform.0.translateX", inputRange: [-1, 0, 1], outputRange: [4, 4, 10] },
      { key: "transform.1.scale", inputRange: [-1, 0, 1], outputRange: [2, 2, 1] },
    ]);
  });

  it("drops and explains what Animated can't interpolate instead of painting it wrong", () => {
    const slide = spin({ keyframes: [{ offset: 0, transform: [{ translateY: "100%" as never }] }] });
    expect(planKeyframes(slide, {})).toEqual({
      tracks: [],
      dropped: ['transform.0.translateY: [0,"100%",0] can\'t be interpolated'],
    });
    const percentAngle = spin({ keyframes: [{ offset: 1, transform: [{ rotate: "50%" as never }] }] });
    expect(planKeyframes(percentAngle, {}).tracks).toEqual([]);
    const differ = spin({ keyframes: [{ offset: 0, transform: [{ scale: 0 }] }, { offset: 1, transform: [{ rotate: "9deg" }] }] });
    expect(planKeyframes(differ, {}).dropped).toEqual(["transform: functions at position 0 differ (scale, rotate)"]);
  });
});

describe("timeline", () => {
  it.each([
    ["normal", { iterations: 2, direction: "normal" }, [[0, 1, 1], [0, 1, 1]]],
    ["reverse", { iterations: 2, direction: "reverse" }, [[1, 0, 1], [1, 0, 1]]],
    ["alternate", { iterations: 2, direction: "alternate" }, [[0, 1, 1], [1, 0, 1]]],
    ["alternate-reverse", { iterations: 3, direction: "alternate-reverse" }, [[1, 0, 1], [0, 1, 1], [1, 0, 1]]],
    ["a fractional count ends part-way", { iterations: 1.5, direction: "normal" }, [[0, 1, 1], [0, 0.5, 0.5]]],
  ] as const)("segments: %s", (_name, animation, segments) => {
    const a = animation as Pick<ResolvedAnimation, "iterations" | "direction">;
    expect(segments.map((_, i) => segmentAt(a, i)).map((s) => [s.from, s.to, s.length])).toEqual(segments);
  });

  it("is a function of elapsed time: phase, then progress", () => {
    const a = spin({ duration: 1000, delay: 200, iterations: 2, direction: "alternate" });
    expect([phaseAt(a, 100), phaseAt(a, 200), phaseAt(a, 2199), phaseAt(a, 2200)]).toEqual(["before", "active", "active", "after"]);
    expect(progressAt(a, 700)).toBeCloseTo(0.5);
    // The second iteration plays backward
    expect(progressAt(a, 1450)).toBeCloseTo(0.75);
    expect(progressAt(spin({ iterations: 1.5, duration: 1000 }), 1250)).toBeCloseTo(0.25);
    expect(progressAt(spin({ duration: 1000 }), 123_456_250)).toBeCloseTo(0.25);
  });

  it.each([
    ["starts on the first frame at once: no flash of the element's own value", {}, 0, -1],
    ["reverse starts on the last frame", { direction: "reverse" }, 1, -1],
    ["fill none waits out the delay on the element's own value", { delay: 100 }, -1, -1],
    ["fill backwards holds the first frame through the delay", { delay: 100, fill: "backwards" }, 0, -1],
    ["fill forwards holds the end of a partial iteration", { iterations: 1.5, fill: "forwards" }, 0, 0.5],
    ["zero duration with fill forwards ends at once", { duration: 0, iterations: 1, fill: "forwards" }, 1, 1],
    ["an endless run that ends at once ends forwards", { duration: 0, direction: "alternate", fill: "forwards" }, 1, 1],
    ["zero iterations never apply", { iterations: 0, fill: "both" }, -1, -1],
  ] as const)("%s", (_name, over, start, end) => {
    const a = spin(over as Partial<ResolvedAnimation>);
    expect(progressAt(a, 0)).toBe(start);
    expect(endProgress(a)).toBe(end);
  });
});

/** One element animated by the given recipe, the way a template's Slot renders it */
function probe(animation: Record<string, unknown>, opacity?: string): NativeRecipe {
  return lowerRecipeNative({
    name: "probe",
    format: 2,
    base: { display: "flex" },
    slots: { dot: { width: "10px", height: "10px", ...(opacity ? { opacity } : {}), animation: [animation] } },
  } as unknown as Recipe);
}

function Probe({ recipe, ...env }: { recipe: NativeRecipe; animate?: boolean; reducedMotion?: boolean }) {
  return (
    <PrismProvider theme="light" reducedMotion={env.reducedMotion ?? false} animate={env.animate}>
      <RecipeScope recipe={recipe} variants={{}} root={new Set()}>
        <Slot name="dot" testID="dot" />
      </RecipeScope>
    </PrismProvider>
  );
}

const dot = () => screen.getByTestId("dot").style;
const degrees = () => Number(/rotate\((-?[\d.]+)deg\)/.exec(dot().transform)?.[1] ?? Number.NaN);
const advance = (ms: number) => act(() => void vi.advanceTimersByTime(ms));

beforeEach(() => void vi.useFakeTimers());
afterEach(() => {
  cleanup();
  vi.useRealTimers();
});

describe("keyframe driver", () => {
  const spinner = probe({ keyframes: "spin", duration: "700ms", easing: "linear", iterations: "infinite" });

  it("spins from the keyframe registry, linearly, and keeps going", () => {
    render(<Probe recipe={spinner} />);
    advance(16);
    const early = degrees();
    advance(350 - 16);
    // Frames land every 16 ms: half a turn, give or take one frame (360/700*16 ≈ 8.2°)
    expect(degrees()).toBeGreaterThan(180 - 9);
    expect(degrees()).toBeLessThanOrEqual(180 + 0.01);
    expect(early).toBeLessThan(10);
    // Past one period it starts over instead of stopping at 360
    advance(700);
    expect(degrees()).toBeGreaterThan(170);
    expect(degrees()).toBeLessThan(190);
  });

  it("follows the timing function within each segment", () => {
    const eased = probe({ keyframes: "spin", duration: "1000ms", easing: [0.42, 0, 1, 1], iterations: 1 });
    render(<Probe recipe={eased} />);
    advance(500);
    // ease-in: well behind linear half-way
    expect(degrees()).toBeGreaterThan(0);
    expect(degrees()).toBeLessThan(140);
  });

  it("with fill none, waits out the delay and returns to the element's own value at the end", () => {
    const once = probe({ keyframes: "fade-in", duration: "100ms", delay: "200ms", iterations: 1 }, "0.5");
    render(<Probe recipe={once} />);
    expect(Number(dot().opacity)).toBe(0.5);
    advance(150);
    expect(Number(dot().opacity)).toBe(0.5);
    advance(80); // inside the run: fade-in starts from 0
    expect(Number(dot().opacity)).toBeLessThan(0.5);
    advance(200);
    expect(Number(dot().opacity)).toBe(0.5);
  });

  it("with fill both, holds the first frame through the delay", () => {
    const held = probe({ keyframes: "fade-in", duration: "100ms", delay: "200ms", iterations: 1, fill: "both" }, "0.5");
    render(<Probe recipe={held} />);
    advance(100);
    expect(Number(dot().opacity)).toBe(0);
  });

  it("keeps a literal duration running under reduced motion, like the web; a token duration snaps", () => {
    render(<Probe recipe={spinner} reducedMotion />);
    advance(350);
    expect(degrees()).toBeGreaterThan(170);
    cleanup();
    const tokenSpin = probe({ keyframes: "spin", duration: "{duration.slow}", easing: "linear", iterations: "infinite" });
    render(<Probe recipe={tokenSpin} reducedMotion />);
    advance(350);
    // Zero duration ends at once; fill none leaves the element's own transform (none)
    expect(dot().transform).toBe("");
  });

  it("runs nothing when the driver is off", () => {
    render(<Probe recipe={spinner} animate={false} />);
    advance(350);
    expect(dot().transform).toBe("");
  });

  it("restarts cleanly under StrictMode's double effect", () => {
    render(
      <StrictMode>
        <Probe recipe={spinner} />
      </StrictMode>,
    );
    advance(350);
    expect(degrees()).toBeGreaterThan(170);
    expect(degrees()).toBeLessThanOrEqual(180.01);
  });

  it("stops a run still in its delay on unmount", () => {
    // Animated stops values whose props detach, but not a delay's own timer
    const later = probe({ keyframes: "spin", duration: "700ms", delay: "5000ms", iterations: "infinite" });
    const { unmount } = render(<Probe recipe={later} />);
    advance(100);
    expect(vi.getTimerCount()).toBeGreaterThan(0);
    unmount();
    expect(vi.getTimerCount()).toBe(0);
  });

  it("keeps its phase when a re-render doesn't change the animation", () => {
    const { rerender } = render(<Probe recipe={spinner} />);
    advance(350);
    rerender(<Probe recipe={spinner} />);
    advance(16);
    expect(degrees()).toBeGreaterThan(180);
    expect(degrees()).toBeLessThan(200);
  });

  it("restarts with the new timing when the animation changes", () => {
    const { rerender } = render(<Probe recipe={spinner} />);
    advance(350);
    const slower = probe({ keyframes: "spin", duration: "1400ms", easing: "linear", iterations: "infinite" });
    rerender(<Probe recipe={slower} />);
    advance(350);
    // A quarter of the new period, from the start
    expect(degrees()).toBeGreaterThan(80);
    expect(degrees()).toBeLessThanOrEqual(90.01);
  });

  it("fill none returns to the element's own value at the end; fill forwards holds the last frame", () => {
    const once = (fill: string) => probe({ keyframes: "spin", duration: "100ms", easing: "linear", iterations: 1, fill });
    render(<Probe recipe={once("none")} />);
    advance(200);
    expect(dot().transform).toBe("");
    cleanup();
    render(<Probe recipe={once("forwards")} />);
    advance(200);
    expect(dot().transform).toBe("rotate(360deg)");
  });

  it("with zero duration, waits out the delay before filling forwards", () => {
    const instant = probe({ keyframes: "spin", duration: "0ms", delay: "200ms", iterations: 1, fill: "forwards" });
    render(<Probe recipe={instant} />);
    advance(100);
    expect(dot().transform).toBe("");
    advance(150);
    expect(dot().transform).toBe("rotate(360deg)");
  });

  it("reports what it can't play instead of dropping it silently", () => {
    const report = vi.fn();
    // Its own translateX against spin's rotate: CSS would interpolate matrices
    const slide = lowerRecipeNative({
      name: "probe",
      format: 2,
      base: { display: "flex" },
      slots: {
        dot: {
          width: "10px",
          height: "10px",
          transform: [{ translateX: "4px" }],
          animation: [{ keyframes: "spin", duration: "700ms", iterations: "infinite" }],
        },
      },
    } as unknown as Recipe);
    render(
      <PrismProvider theme="light" reducedMotion={false} onReducedEffect={report}>
        <RecipeScope recipe={slide} variants={{}} root={new Set()}>
          <Slot name="dot" testID="dot" />
        </RecipeScope>
      </PrismProvider>,
    );
    expect(report).toHaveBeenCalledTimes(1);
    expect(report.mock.calls[0]![0]).toMatchObject({ recipe: "probe", slot: "dot", property: "animation" });
    expect(report.mock.calls[0]![0].detail).toBe("transform: functions at position 0 differ (translateX, rotate)");
    // The element keeps its own transform rather than a half-animated one
    expect(dot().transform).toBe("translateX(4px)");
  });
});

/** A root slot with its own state, variants and animations */
function animated(base: Record<string, unknown>, variants: Record<string, unknown> = {}): NativeRecipe {
  return lowerRecipeNative({ name: "probe", format: 2, base: { display: "flex", width: "10px", height: "10px", ...base }, variants } as unknown as Recipe);
}

function Root(props: { recipe: NativeRecipe; variants?: Record<string, string | boolean>; root?: Set<string>; report?: () => void }) {
  return (
    <PrismProvider theme="light" reducedMotion={false} onReducedEffect={props.report}>
      <RecipeScope recipe={props.recipe} variants={props.variants ?? {}} root={props.root ?? new Set()}>
        <Slot name="root" testID="dot" />
      </RecipeScope>
    </PrismProvider>
  );
}

describe("keyframe driver with other motion", () => {
  const linear = { easing: "linear" };

  it("an animation still in its delay doesn't hide an earlier one that runs", () => {
    const r = animated({
      animation: [
        { keyframes: "fade-in", duration: "300ms", ...linear, iterations: 1 },
        { keyframes: "fade-out", duration: "300ms", ...linear, delay: "300ms", iterations: 1, fill: "forwards" },
      ],
    });
    render(<Root recipe={r} />);
    advance(150);
    expect(Number(dot().opacity)).toBeCloseTo(0.5, 1);
    // Then the later one takes over, and holds its end
    advance(300);
    expect(Number(dot().opacity)).toBeCloseTo(0.5, 1);
    advance(400);
    expect(Number(dot().opacity)).toBe(0);
  });

  it("the later animation replaces the whole transform, as in CSS", () => {
    const r = animated({
      animation: [
        { keyframes: "spin", duration: "1000ms", ...linear, iterations: "infinite" },
        { keyframes: "pop-in", duration: "1000ms", ...linear, iterations: "infinite" },
      ],
    });
    render(<Root recipe={r} />);
    advance(300);
    expect(dot().transform).toMatch(/^scale\([\d.]+\)$/);
  });

  it("leaves transitions alone once a fill-none animation has ended", () => {
    const r = animated(
      { transition: [{ property: "opacity", duration: "1000ms", ...linear }], animation: [{ keyframes: "fade-in", duration: "100ms", ...linear, iterations: 1 }] },
      { dim: { true: { opacity: "0.2" } } },
    );
    const view = render(<Root recipe={r} />);
    advance(300);
    expect(Number(dot().opacity)).toBe(1);
    view.rerender(<Root recipe={r} variants={{ dim: true }} />);
    advance(500);
    expect(Number(dot().opacity)).toBeCloseTo(0.6, 1);
  });

  it("leaves transitions alone while an animation waits out its delay", () => {
    const r = animated(
      {
        transition: [{ property: "transform", duration: "1000ms", ...linear }],
        animation: [{ keyframes: "pop-in", duration: "100ms", ...linear, delay: "10000ms", iterations: 1 }],
      },
      { size: { a: { transform: [{ scale: 1 }] }, b: { transform: [{ scale: 2 }] } } },
    );
    const view = render(<Root recipe={r} variants={{ size: "a" }} />);
    advance(50);
    view.rerender(<Root recipe={r} variants={{ size: "b" }} />);
    advance(500);
    expect(Number(/scale\(([\d.]+)\)/.exec(dot().transform)?.[1])).toBeCloseTo(1.5, 1);
  });

  it("resumes where its timeline is after a state it can't play", () => {
    const r = animated({
      animation: [{ keyframes: "spin", duration: "1000ms", ...linear, iterations: "infinite" }],
      _hover: { transform: [{ translateX: "4px" }] },
    });
    const view = render(<Root recipe={r} report={() => {}} />);
    advance(250);
    view.rerender(<Root recipe={r} root={new Set(["hover"])} report={() => {}} />);
    expect(dot().transform).toBe("translateX(4px)");
    advance(250);
    view.rerender(<Root recipe={r} report={() => {}} />);
    advance(16);
    // 516 ms in: about 186°, not frozen and not restarted
    expect(degrees()).toBeGreaterThan(175);
    expect(degrees()).toBeLessThan(195);
    advance(250);
    expect(degrees()).toBeGreaterThan(260);
  });

  it("reports each distinct reason it can't play", () => {
    const r = animated(
      { animation: [{ keyframes: "spin", duration: "1000ms", ...linear, iterations: "infinite" }] },
      { k: { a: { transform: [{ translateX: "4px" }] }, b: { transform: [{ scale: 2 }] } } },
    );
    const report = vi.fn();
    const view = render(<Root recipe={r} variants={{ k: "a" }} report={report} />);
    view.rerender(<Root recipe={r} variants={{ k: "b" }} report={report} />);
    expect(report.mock.calls.map((c) => c[0].detail)).toEqual([
      "transform: functions at position 0 differ (translateX, rotate)",
      "transform: functions at position 0 differ (scale, rotate)",
    ]);
  });

  it("costs nothing up front for a large iteration count", () => {
    const many = probe({ keyframes: "spin", duration: "1000ms", ...linear, iterations: 5_000_000 });
    const before = performance.now();
    render(<Probe recipe={many} />);
    advance(1250);
    expect(performance.now() - before).toBeLessThan(2000);
    expect(degrees()).toBeGreaterThan(80);
    expect(degrees()).toBeLessThan(100);
  });
});
