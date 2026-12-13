/**
 * The keyframe animation driver over the built-in Animated API, so it runs
 * wherever transitions do (Windows included). `Slot` runs it on whatever the
 * recipe animates; templates never touch it.
 *
 * One Animated.Value per animation is the progress through one iteration,
 * driven linearly; each animated value interpolates across the frame offsets
 * with the animation's timing function applied per segment, which is how
 * CSS applies animation-timing-function between keyframes. The timing
 * function is baked into sampled points (the native driver ignores
 * interpolate's easing), so both drivers paint the same curve. Progress -1
 * means "not applying": the element shows its own value.
 *
 * Each animation has its own timeline from the moment it applies, as in CSS:
 * its phase and progress are functions of elapsed time, so a run Animated
 * stopped (its props detached) resumes where the timeline is. Only animations
 * in effect write to the style; the last one wins per property.
 *
 * Runs on the native driver where the caller allows it (Android and iOS, on
 * a slot nothing JS-driven shares a style with; see keyframe-loop.ts):
 * keyframes animate only opacity and transform, which it can, and every
 * endless run is one native loop, so a spinner keeps turning while JS is
 * busy. Elsewhere (Windows, macOS, web) it runs on the JS thread.
 */
import { useEffect, useReducer, useRef } from "react";
import { Animated, Easing } from "react-native";
import type { ResolvedAnimation } from "@defied/prism-core/styles";

import {
  bakeEasing,
  INACTIVE,
  type KeyframeTrack,
  loopsNatively,
  loopTimeAt,
  loopTrack,
  now,
  periodOf,
  periodsPerLoop,
  reversed,
  waitUntil,
} from "./keyframe-loop";
import type { Animatable } from "./motion-plan";

export type { KeyframeTrack } from "./keyframe-loop";

/** What CSS interpolates a missing transform function as */
const IDENTITY: Readonly<Record<string, Animatable>> = {
  translateX: 0,
  translateY: 0,
  scale: 1,
  scaleX: 1,
  scaleY: 1,
  rotate: "0deg",
};
const ANGLE = /^-?\d*\.?\d+deg$/;

/** The tracks Animated can play, and what it can't, with the reason */
export interface KeyframePlan {
  tracks: KeyframeTrack[];
  dropped: string[];
}

type Op = Readonly<Record<string, unknown>>;
type Style = Readonly<Record<string, unknown>>;
interface Point {
  offset: number;
  value: unknown;
}

/** A property's points across one iteration; a missing first or last frame holds the element's own value */
function pointsOf<T>(frames: readonly { offset: number; value: T | undefined }[], own: T): { offset: number; value: T }[] {
  const given = frames.filter((f): f is { offset: number; value: T } => f.value !== undefined);
  return [
    ...(given[0]?.offset === 0 ? [] : [{ offset: 0, value: own }]),
    ...given,
    ...(given.at(-1)?.offset === 1 ? [] : [{ offset: 1, value: own }]),
  ];
}

const sameKind = (values: unknown[]) =>
  values.every((v) => typeof v === "number") || values.every((v) => typeof v === "string" && ANGLE.test(v));

function track(key: string, own: unknown, points: Point[]): KeyframeTrack | string {
  const outputRange = [own, ...points.map((p) => p.value)];
  if (!sameKind(outputRange)) return `${key}: ${JSON.stringify(outputRange)} can't be interpolated`;
  return { key, inputRange: [INACTIVE, ...points.map((p) => p.offset)], outputRange: outputRange as Animatable[] };
}

const fnOf = (op: Op | undefined) => (op ? Object.keys(op)[0] : undefined);

/**
 * Transform tracks, one per op position. Lists of different lengths pad with
 * the identity, as CSS does; a position whose function differs between
 * frames (or from the element's own) would need matrix interpolation, so the
 * whole transform is dropped rather than painted wrong.
 */
function transformTracks(points: { offset: number; value: readonly Op[] }[], own: readonly Op[]): KeyframeTrack[] | string {
  const lists = [own, ...points.map((p) => p.value)];
  const length = Math.max(...lists.map((l) => l.length));
  const tracks: KeyframeTrack[] = [];
  for (let i = 0; i < length; i++) {
    const fns = new Set(lists.map((l) => fnOf(l[i])).filter((f) => f !== undefined));
    const [fn] = fns;
    if (fns.size !== 1 || fn === undefined) return `transform: functions at position ${i} differ (${[...fns].join(", ")})`;
    const at = (l: readonly Op[]) => l[i]?.[fn] ?? IDENTITY[fn];
    const planned = track(`transform.${i}.${fn}`, at(own), points.map((p) => ({ offset: p.offset, value: at(p.value) })));
    if (typeof planned === "string") return planned;
    tracks.push(planned);
  }
  return tracks;
}

/** One track per animated value (pure), planned against the element's settled style. */
export function planKeyframes(animation: ResolvedAnimation, style: Style): KeyframePlan {
  const frames = [...animation.keyframes].sort((a, b) => a.offset - b.offset);
  const tracks: KeyframeTrack[] = [];
  const dropped: string[] = [];
  const add = (planned: KeyframeTrack | KeyframeTrack[] | string) => {
    if (typeof planned === "string") dropped.push(planned);
    else tracks.push(...[planned].flat());
  };
  if (frames.some((f) => f.opacity !== undefined)) {
    const own = style.opacity ?? 1;
    add(track("opacity", own, pointsOf(frames.map((f) => ({ offset: f.offset, value: f.opacity as unknown })), own)));
  }
  if (frames.some((f) => f.transform !== undefined)) {
    const own = (style.transform ?? []) as readonly Op[];
    const points = pointsOf(frames.map((f) => ({ offset: f.offset, value: f.transform as readonly Op[] | undefined })), own);
    add(transformTracks(points, own));
  }
  return { tracks, dropped };
}

interface Segment {
  from: number;
  to: number;
  /** Fraction of one iteration's duration */
  length: number;
}

type Timing = Pick<ResolvedAnimation, "iterations" | "direction" | "duration" | "delay" | "fill">;

const count = (a: Pick<Timing, "iterations">) => (a.iterations === "infinite" ? Number.POSITIVE_INFINITY : a.iterations);

/** Iteration i's progress segment (pure); the last one is partial for a fractional count */
export function segmentAt(animation: Pick<Timing, "iterations" | "direction">, i: number): Segment {
  const length = Math.min(1, count(animation) - i);
  return reversed(animation.direction, i) ? { from: 1, to: 1 - length, length } : { from: 0, to: length, length };
}

const fillsBackwards = (a: Timing) => a.fill === "backwards" || a.fill === "both";
const fillsForwards = (a: Timing) => a.fill === "forwards" || a.fill === "both";

export type Phase = "before" | "active" | "after";

/** Where a timeline is, ms after the animation applied (pure) */
export function phaseAt(animation: Timing, elapsed: number): Phase {
  if (elapsed < animation.delay) return "before";
  const active = animation.duration * count(animation);
  return animation.duration > 0 && elapsed - animation.delay < active ? "active" : "after";
}

/** The progress once the run is over (pure): the last frame reached when filling forwards */
export function endProgress(animation: Timing): number {
  if (!fillsForwards(animation) || count(animation) <= 0) return INACTIVE;
  // An endless run that ends at once (zero duration) ends on its direction's last frame
  if (animation.iterations === "infinite") return animation.direction.endsWith("reverse") ? 0 : 1;
  return segmentAt(animation, Math.ceil(count(animation)) - 1).to;
}

/** The progress shown ms after the animation applied (pure); INACTIVE while it doesn't apply */
export function progressAt(animation: Timing, elapsed: number): number {
  const phase = phaseAt(animation, elapsed);
  if (phase === "before") return fillsBackwards(animation) && count(animation) > 0 ? segmentAt(animation, 0).from : INACTIVE;
  if (phase === "after") return endProgress(animation);
  const into = (elapsed - animation.delay) / animation.duration;
  const i = Math.floor(into);
  const s = segmentAt(animation, i);
  return s.from + Math.sign(s.to - s.from) * (into - i);
}

function timing(value: Animated.Value, toValue: number, duration: number, native: boolean): Animated.CompositeAnimation {
  // isInteraction false: an endless run must not hold InteractionManager (FlatList waits on it)
  return Animated.timing(value, { toValue, duration, easing: Easing.linear, useNativeDriver: native, isInteraction: false });
}

/** Whole iterations [from, to): a jump to each one's start, then its run */
function iterations(value: Animated.Value, a: Timing, from: number, to: number, native: boolean): Animated.CompositeAnimation[] {
  return Array.from({ length: Math.max(0, to - from) }, (_, k) => {
    const s = segmentAt(a, from + k);
    return [timing(value, s.from, 0, native), timing(value, s.to, a.duration * s.length, native)];
  }).flat();
}

/**
 * The rest of an active run from `into` ms past its delay. Iterations repeat
 * as a loop of one period (two when alternating), so a large count costs
 * nothing up front.
 */
function playFrom(value: Animated.Value, a: Timing, into: number, native: boolean): Animated.CompositeAnimation {
  const i = Math.floor(into / a.duration);
  const s = segmentAt(a, i);
  const rest = (s.length - (into / a.duration - i)) * a.duration;
  const period = periodOf(a.direction);
  const next = i + 1;
  const aligned = Math.ceil(next / period) * period;
  const play = (from: number, to: number) => iterations(value, a, from, to, native);
  // Not reset between iterations: each period starts with its own jump, and a
  // reset would jump to the value's starting value first
  const loop = (times: number) =>
    Animated.loop(Animated.sequence(play(aligned, aligned + period)), { iterations: times, resetBeforeIteration: false });
  const first = timing(value, s.to, rest, native);
  if (a.iterations === "infinite") return Animated.sequence([first, ...play(next, aligned), loop(-1)]);
  const end = Math.ceil(count(a));
  const periods = Math.max(0, Math.floor((Math.floor(count(a)) - aligned) / period));
  if (periods === 0) return Animated.sequence([first, ...play(next, end)]);
  return Animated.sequence([first, ...play(next, aligned), loop(periods), ...play(aligned + periods * period, end)]);
}

/**
 * An endless run on the native driver: one native loop of `value` 0 -> n
 * periods, the timeline's offset in `phase` (the time shown is
 * (value + phase) mod period). A native loop restarts each iteration from
 * where it started, 0, with no JS between iterations; only a delay's end
 * goes through a JS timer. Detached (nothing it animates is shown), it runs
 * nothing but that timer. Returns its stop.
 */
function runLoop(value: Animated.Value, phase: Animated.Value, a: Timing, start: number, attached: boolean, onPhase: () => void): () => void {
  const span = periodsPerLoop(a) * periodOf(a.direction);
  value.setValue(0);
  phase.setValue(loopTimeAt(a, now() - start));
  const loop = attached ? Animated.loop(timing(value, span, a.duration * span, true), { iterations: -1 }) : null;
  if (phaseAt(a, now() - start) === "active") {
    loop?.start();
    return () => loop?.stop();
  }
  const cancel = waitUntil(start + a.delay, () => {
    onPhase();
    loop?.start();
  });
  return () => {
    cancel();
    loop?.stop();
  };
}

/** Plays one timeline from where it is; `onPhase` fires when it enters its next phase. Returns its stop. */
function run(value: Animated.Value, a: Timing, start: number, native: boolean, onPhase: () => void): () => void {
  const elapsed = now() - start;
  value.setValue(progressAt(a, elapsed));
  const phase = phaseAt(a, elapsed);
  if (phase === "after") return () => {};
  let stop = () => {};
  const play = (into: number) => {
    if (a.duration <= 0 || count(a) <= 0) {
      value.setValue(endProgress(a));
      onPhase();
      return;
    }
    const animation = playFrom(value, a, into, native);
    animation.start(({ finished }) => {
      if (!finished) return;
      value.setValue(endProgress(a));
      onPhase();
    });
    stop = () => animation.stop();
  };
  if (phase === "active") {
    play(elapsed - a.delay);
  } else {
    // A plain timer, not Animated.delay: Animated doesn't stop a delay's own value on unmount
    stop = waitUntil(start + a.delay, () => {
      onPhase();
      play(0);
    });
  }
  return () => stop();
}

/** Writes animated values over a style: an animated transform replaces the element's own, as in CSS. */
function applyAnimated(style: Style, values: ReadonlyMap<string, unknown>): Record<string, unknown> {
  const transform: { index: number; op: Record<string, unknown> }[] = [];
  let out: Record<string, unknown> = { ...style };
  for (const [key, value] of values) {
    if (!key.startsWith("transform.")) {
      out = { ...out, [key]: value };
      continue;
    }
    const [, index, fn] = key.split(".") as [string, string, string];
    transform.push({ index: Number(index), op: { [fn]: value } });
  }
  if (transform.length === 0) return out;
  return { ...out, transform: [...transform].sort((a, b) => a.index - b.index).map((t) => t.op) };
}

/** The style property a track writes: transform is one property, as in CSS */
const propertyOf = (key: string) => key.split(".")[0] as string;

export interface KeyframeResult {
  style: Record<string, unknown>;
  /** What the driver couldn't play, with the reason; Slot reports these */
  dropped: string[];
}

interface Timelines {
  key: string;
  native: boolean;
  animations: readonly ResolvedAnimation[];
  /** When they applied (now()) */
  start: number;
  /** Progress per animation; for a native loop, time driven 0 -> period */
  values: Animated.Value[];
  /** A native loop's offset in its period (unused otherwise) */
  phases: Animated.Value[];
}

/**
 * @param style what the element shows now (transitions may be mid-flight)
 * @param base the settled style the frames are planned against
 * @param enabled false when no driver should run (PrismProvider animate=false,
 *   or the platform's animation capability is "drop"); reduced motion arrives
 *   from the resolver as zero token durations.
 * @param native run on the native driver; only when nothing JS-driven shares
 *   the element's style (a value made native takes its style node with it)
 */
export function useKeyframes(
  style: Style,
  base: Style,
  animations: readonly ResolvedAnimation[],
  enabled: boolean,
  native = false,
): KeyframeResult {
  const active = enabled ? animations : [];
  // New timelines only when what is animated changes, not on every resolve;
  // a value once native stays native, so the driver is part of the key
  const key = JSON.stringify([native, active]);
  const timelines = useRef<Timelines | null>(null);
  if (timelines.current?.key !== key) {
    timelines.current = {
      key,
      native,
      animations: active,
      start: now(),
      values: active.map((a) => new Animated.Value(loopsNatively(a, native) ? 0 : progressAt(a, 0))),
      phases: active.map(() => new Animated.Value(0)),
    };
  }
  const t = timelines.current;
  // Re-render when a timeline changes phase: what's in effect may change
  const [, onPhase] = useReducer((n: number) => n + 1, 0);

  const elapsed = now() - t.start;
  const plans = active.map((a) => planKeyframes(a, base));
  // Per property, the last animation in effect wins; the rest leave the style alone
  const winner = new Map<string, number>();
  active.forEach((a, i) => {
    if (progressAt(a, elapsed) === INACTIVE) return;
    for (const track of plans[i]?.tracks ?? []) winner.set(propertyOf(track.key), i);
  });
  const animated = new Map<string, unknown>();
  const attached = active.map((a, i) => {
    const looped = loopsNatively(a, t.native);
    const value = t.values[i] as Animated.Value;
    const driver = looped ? Animated.modulo(Animated.add(value, t.phases[i] as Animated.Value), periodOf(a.direction)) : value;
    const mine = (plans[i]?.tracks ?? []).filter((track) => winner.get(propertyOf(track.key)) === i);
    for (const track of mine) {
      const baked = bakeEasing(track, a.easing);
      const { inputRange, outputRange } = looped ? loopTrack(baked, a.direction) : baked;
      animated.set(track.key, driver.interpolate({ inputRange, outputRange: outputRange as number[] | string[], extrapolate: "clamp" }));
    }
    return mine.map((track) => track.key);
  });

  // Animated stops a value whose last interpolation detaches: whenever what's
  // attached changes, the runs restart from where their timelines are
  const signature = JSON.stringify(attached);
  const runs = useRef<{ timelines: Timelines; signature: string; attached: string[][] } | null>(null);
  if (runs.current?.timelines !== t || runs.current.signature !== signature) runs.current = { timelines: t, signature, attached };
  const current = runs.current;
  useEffect(() => {
    const { animations: list, start, values, phases, native: onNative } = current.timelines;
    const stops = list.map((a, i) => {
      const value = values[i] as Animated.Value;
      if (loopsNatively(a, onNative)) {
        return runLoop(value, phases[i] as Animated.Value, a, start, (current.attached[i]?.length ?? 0) > 0, onPhase);
      }
      return run(value, a, start, onNative, onPhase);
    });
    return () => {
      for (const stop of stops) stop();
    };
  }, [current]);

  return { style: animated.size ? applyAnimated(style, animated) : { ...style }, dropped: plans.flatMap((p) => p.dropped) };
}
