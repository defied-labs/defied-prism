/**
 * The keyframe animation driver over the built-in Animated API, so it runs
 * wherever transitions do (Windows included). `Slot` runs it on whatever the
 * recipe animates; templates never touch it.
 *
 * One Animated.Value per animation is the progress through one iteration,
 * driven linearly; each animated value interpolates across the frame offsets
 * with the animation's timing function applied per segment, which is how
 * CSS applies animation-timing-function between keyframes. Progress -1 means
 * "not applying": the element shows its own value.
 *
 * Each animation has its own timeline from the moment it applies, as in CSS:
 * its phase and progress are functions of elapsed time, so a run Animated
 * stopped (its props detached) resumes where the timeline is. Only animations
 * in effect write to the style; the last one wins per property.
 *
 * Runs on the JS thread (useNativeDriver: false), as transitions do: the
 * native driver can't animate every property a recipe may.
 */
import { useEffect, useReducer, useRef } from "react";
import { Animated, Easing } from "react-native";
import type { ResolvedAnimation } from "@defied/prism-core/styles";

import type { Animatable } from "./motion-plan";

const INACTIVE = -1;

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

export interface KeyframeTrack {
  /** "opacity", or "transform.<index>.<function>" for one transform op */
  key: string;
  /** Frame offsets, led by INACTIVE (the element's own value) */
  inputRange: number[];
  outputRange: Animatable[];
}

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

/** Whether iteration i plays backward */
function reversed(direction: ResolvedAnimation["direction"], i: number): boolean {
  if (direction === "reverse") return true;
  if (direction === "alternate") return i % 2 === 1;
  if (direction === "alternate-reverse") return i % 2 === 0;
  return false;
}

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

function timing(value: Animated.Value, toValue: number, duration: number): Animated.CompositeAnimation {
  // isInteraction false: an endless run must not hold InteractionManager (FlatList waits on it)
  return Animated.timing(value, { toValue, duration, easing: Easing.linear, useNativeDriver: false, isInteraction: false });
}

/** Whole iterations [from, to): a jump to each one's start, then its run */
function iterations(value: Animated.Value, a: Timing, from: number, to: number): Animated.CompositeAnimation[] {
  const out: Animated.CompositeAnimation[] = [];
  for (let i = from; i < to; i++) {
    const s = segmentAt(a, i);
    out.push(timing(value, s.from, 0), timing(value, s.to, a.duration * s.length));
  }
  return out;
}

/**
 * The rest of an active run from `into` ms past its delay. Iterations repeat
 * as a loop of one period (two when alternating), so a large count costs
 * nothing up front.
 */
function playFrom(value: Animated.Value, a: Timing, into: number): Animated.CompositeAnimation {
  const i = Math.floor(into / a.duration);
  const s = segmentAt(a, i);
  const rest = (s.length - (into / a.duration - i)) * a.duration;
  const period = a.direction.startsWith("alternate") ? 2 : 1;
  const next = i + 1;
  const aligned = Math.ceil(next / period) * period;
  const loop = (times: number) =>
    Animated.loop(Animated.sequence(iterations(value, a, aligned, aligned + period)), { iterations: times });
  const steps = [timing(value, s.to, rest)];
  if (a.iterations === "infinite") {
    steps.push(...iterations(value, a, next, aligned), loop(-1));
    return Animated.sequence(steps);
  }
  const end = Math.ceil(count(a));
  const periods = Math.max(0, Math.floor((Math.floor(count(a)) - aligned) / period));
  if (periods === 0) {
    steps.push(...iterations(value, a, next, end));
  } else {
    steps.push(...iterations(value, a, next, aligned), loop(periods), ...iterations(value, a, aligned + periods * period, end));
  }
  return Animated.sequence(steps);
}

/** Plays one timeline from `elapsed`; `onPhase` fires when it enters its next phase. Returns its stop. */
function run(value: Animated.Value, a: Timing, elapsed: number, onPhase: () => void): () => void {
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
    const animation = playFrom(value, a, into);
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
    const timer = setTimeout(() => {
      onPhase();
      play(0);
    }, a.delay - elapsed);
    stop = () => clearTimeout(timer);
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
  animations: readonly ResolvedAnimation[];
  /** When they applied (Date.now) */
  start: number;
  values: Animated.Value[];
}

/**
 * @param style what the element shows now (transitions may be mid-flight)
 * @param base the settled style the frames are planned against
 * @param enabled false when no driver should run (PrismProvider animate=false,
 *   or the platform's animation capability is "drop"); reduced motion arrives
 *   from the resolver as zero token durations.
 */
export function useKeyframes(
  style: Style,
  base: Style,
  animations: readonly ResolvedAnimation[],
  enabled: boolean,
): KeyframeResult {
  const active = enabled ? animations : [];
  // New timelines only when what is animated changes, not on every resolve
  const key = JSON.stringify(active);
  const timelines = useRef<Timelines | null>(null);
  if (timelines.current?.key !== key) {
    timelines.current = { key, animations: active, start: Date.now(), values: active.map((a) => new Animated.Value(progressAt(a, 0))) };
  }
  const t = timelines.current;
  // Re-render when a timeline changes phase: what's in effect may change
  const [, onPhase] = useReducer((n: number) => n + 1, 0);

  const elapsed = Date.now() - t.start;
  const plans = active.map((a) => planKeyframes(a, base));
  // Per property, the last animation in effect wins; the rest leave the style alone
  const winner = new Map<string, number>();
  active.forEach((a, i) => {
    if (progressAt(a, elapsed) === INACTIVE) return;
    for (const track of plans[i]?.tracks ?? []) winner.set(propertyOf(track.key), i);
  });
  const animated = new Map<string, unknown>();
  const attached = active.map((a, i) => {
    const easing = Easing.bezier(...a.easing);
    const value = t.values[i] as Animated.Value;
    const mine = (plans[i]?.tracks ?? []).filter((track) => winner.get(propertyOf(track.key)) === i);
    for (const track of mine) {
      const outputRange = track.outputRange as number[] | string[];
      animated.set(track.key, value.interpolate({ inputRange: track.inputRange, outputRange, easing, extrapolate: "clamp" }));
    }
    return mine.map((track) => track.key);
  });

  // Animated stops a value whose last interpolation detaches: whenever what's
  // attached changes, the runs restart from where their timelines are
  const signature = JSON.stringify(attached);
  const runs = useRef<{ timelines: Timelines; signature: string } | null>(null);
  if (runs.current?.timelines !== t || runs.current.signature !== signature) runs.current = { timelines: t, signature };
  const current = runs.current;
  useEffect(() => {
    const { animations: list, start, values } = current.timelines;
    const stops = list.map((a, i) => run(values[i] as Animated.Value, a, Date.now() - start, onPhase));
    return () => {
      for (const stop of stops) stop();
    };
  }, [current]);

  return { style: animated.size ? applyAnimated(style, animated) : { ...style }, dropped: plans.flatMap((p) => p.dropped) };
}
