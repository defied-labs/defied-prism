/**
 * The pure parts of the keyframe driver that let it run on the native driver
 * (keyframes.ts runs them):
 * - the timing function baked into interpolation points, since the native
 *   driver ignores interpolate's easing;
 * - an endless run as one native loop over a time track, so no JS runs
 *   between iterations, not even to start the loop;
 * - which slots may use the native driver at all.
 */
import { Easing } from "react-native";
import type { NativeRecipe, ResolvedAnimation, TransitionSpec } from "@defied/prism-core/styles";
import { TEXT_PROPERTIES } from "@defied/prism-core/styles";

import type { Animatable } from "./motion-plan";

/** Progress meaning "not applying": the element shows its own value */
export const INACTIVE = -1;

/** The timelines' clock: monotonic, so a wall-clock step (NTP, a user's change) can't move them */
export const now = (): number =>
  typeof performance !== "undefined" && typeof performance.now === "function" ? performance.now() : Date.now();

/** Runs `fn` once `now()` reaches `deadline`; a timer firing early re-arms. Returns its cancel. */
export function waitUntil(deadline: number, fn: () => void): () => void {
  let timer: ReturnType<typeof setTimeout>;
  const arm = () => {
    timer = setTimeout(() => (now() >= deadline ? fn() : arm()), Math.max(0, deadline - now()));
  };
  arm();
  return () => clearTimeout(timer);
}

export interface KeyframeTrack {
  /** "opacity", or "transform.<index>.<function>" for one transform op */
  key: string;
  /** Frame offsets, led by INACTIVE (the element's own value) */
  inputRange: number[];
  outputRange: Animatable[];
}

type Direction = ResolvedAnimation["direction"];
type Bezier = readonly [number, number, number, number];

/** Whether iteration i plays backward */
export function reversed(direction: Direction, i: number): boolean {
  if (direction === "reverse") return true;
  if (direction === "alternate") return i % 2 === 1;
  if (direction === "alternate-reverse") return i % 2 === 0;
  return false;
}

/** Even pieces every eased segment starts with, so a symmetric curve can't pass one midpoint check */
const PIECES = 8;
/** A piece splits while its midpoint is further than this off its chord (fraction of the segment's change) */
const TOLERANCE = 0.001;
/** At most 2^DEPTH pieces per starting piece */
const DEPTH = 6;
const isLinear = (e: Bezier) => e[0] === e[1] && e[2] === e[3];

function mix(from: Animatable, to: Animatable, t: number): Animatable {
  if (typeof from === "number" && typeof to === "number") return from + (to - from) * t;
  const [a, b] = [from, to].map((v) => Number.parseFloat(String(v))) as [number, number];
  return `${a + (b - a) * t}deg`;
}

/** Local progress points in (a, b] where the curve needs them, ending at b */
function split(ease: (t: number) => number, a: number, b: number, depth: number): number[] {
  const m = (a + b) / 2;
  if (depth === 0 || Math.abs(ease(m) - (ease(a) + ease(b)) / 2) <= TOLERANCE) return [b];
  return [...split(ease, a, m, depth - 1), ...split(ease, m, b, depth - 1)];
}

/** The local progress points of one eased segment, the last one 1 */
const curvePoints = (ease: (t: number) => number) =>
  Array.from({ length: PIECES }, (_, j) => split(ease, j / PIECES, (j + 1) / PIECES, DEPTH)).flat();

/**
 * A track with the timing function baked in as extra points (pure): each
 * segment between frames gets points on its eased curve, denser where it
 * bends, so a plain linear interpolation paints what interpolate's easing
 * would (within 0.5%, keyframes-native.test.ts). The jump from INACTIVE and
 * zero-length segments stay as they are.
 */
export function bakeEasing(track: KeyframeTrack, easing: Bezier): KeyframeTrack {
  if (isLinear(easing)) return track;
  const ease = Easing.bezier(...easing);
  const local = curvePoints(ease);
  const points = track.inputRange.flatMap((x1, k) => {
    const x0 = track.inputRange[k - 1] as number;
    const end = { x: x1, y: track.outputRange[k] as Animatable };
    if (k < 2 || x1 <= x0) return [end];
    const [y0, y1] = [track.outputRange[k - 1] as Animatable, end.y];
    const inner = local.slice(0, -1).map((t) => ({ x: x0 + (x1 - x0) * t, y: mix(y0, y1, ease(t)) }));
    return [...inner, end];
  });
  return { key: track.key, inputRange: points.map((p) => p.x), outputRange: points.map((p) => p.y) };
}

/** Iterations in one loop period: two when alternating, so a period ends where it starts */
export const periodOf = (direction: Direction) => (direction.startsWith("alternate") ? 2 : 1);

/**
 * How long one native loop iteration lasts, in periods of the run. Android
 * repeats a frame at each iteration's seam and rounds a timing to whole
 * frames, so the native clock drifts from the timeline by up to a frame per
 * iteration; iterations of about 10 s keep that to one frame per 10 s.
 */
const LOOP_SPAN_MS = 10_000;
export const periodsPerLoop = (a: Pick<ResolvedAnimation, "duration" | "direction">) =>
  Math.max(1, Math.ceil(LOOP_SPAN_MS / (a.duration * periodOf(a.direction))));

/** Whether a run is one native loop: endless and taking time */
export function loopsNatively(a: Pick<ResolvedAnimation, "iterations" | "duration">, native: boolean): boolean {
  return native && a.iterations === "infinite" && a.duration > 0;
}

/**
 * A progress track as a time track over one period (pure): x in [0, period]
 * is iterations elapsed, each iteration's frames in its own direction. A
 * loop that drives x linearly then paints what the progress driver would.
 */
export function loopTrack(track: KeyframeTrack, direction: Direction): KeyframeTrack {
  const frames = track.inputRange.slice(1).map((x, j) => ({ x, y: track.outputRange[j + 1] as Animatable }));
  const points = Array.from({ length: periodOf(direction) }, (_, k) =>
    reversed(direction, k) ? [...frames].reverse().map((p) => ({ x: k + 1 - p.x, y: p.y })) : frames.map((p) => ({ x: k + p.x, y: p.y })),
  ).flat();
  return {
    key: track.key,
    inputRange: [INACTIVE, ...points.map((p) => p.x)],
    outputRange: [track.outputRange[0] as Animatable, ...points.map((p) => p.y)],
  };
}

/** Where a looping run is in its period, ms after it applied (pure); 0 until its delay ends */
export function loopTimeAt(a: Pick<ResolvedAnimation, "duration" | "delay" | "direction">, elapsed: number): number {
  if (elapsed < a.delay) return 0;
  return ((elapsed - a.delay) / a.duration) % periodOf(a.direction);
}

const boxTransitioned = new WeakMap<NativeRecipe, Map<string, boolean>>();

/**
 * Whether a slot may run keyframes on the native driver (pure, memoized per
 * recipe): on Android and iOS, and only if no rule for the slot transitions
 * a box property in any state. A value made native takes its whole style
 * node with it, which would break a JS-driven transition there; deciding
 * from the recipe, not the current state, keeps a hover from switching
 * drivers and restarting the timeline. Text transitions run in PrismText.
 */
export function nativeKeyframesFor(os: string, recipe: NativeRecipe, slot: string, part?: string): boolean {
  if (os !== "android" && os !== "ios") return false;
  const bySlot = boxTransitioned.get(recipe) ?? new Map<string, boolean>();
  boxTransitioned.set(recipe, bySlot);
  const id = JSON.stringify([slot, part ?? null]);
  if (!bySlot.has(id)) {
    const transitions = recipe.rules
      .filter((r) => r.target.slot === slot && (r.target.part ?? undefined) === part)
      .flatMap((r) => (Array.isArray(r.style.transition) ? (r.style.transition as TransitionSpec[]) : []));
    bySlot.set(
      id,
      transitions.some((t) => !TEXT_PROPERTIES.has(t.property)),
    );
  }
  return !bySlot.get(id);
}
