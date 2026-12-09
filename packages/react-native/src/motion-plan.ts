/**
 * Transition planning (pure). Which style values a recipe transitions, and
 * how to blend two of them, so the driver can retarget mid-flight from the
 * value on screen instead of jumping back to the previous target.
 */
import type { ResolvedTransition } from "@defied/prism-core/styles";

export type Animatable = number | string;

export interface Track {
  /** "backgroundColor", or "transform.0.translateX" for one transform op */
  key: string;
  target: Animatable;
  transition: ResolvedTransition;
  /** Start value for a track that didn't exist: identity, for a transform leaving "none" */
  enter?: Animatable;
}

/** What CSS interpolates "none" as, per transform function */
const IDENTITY: Readonly<Record<string, Animatable>> = {
  translateX: 0,
  translateY: 0,
  scale: 1,
  scaleX: 1,
  scaleY: 1,
  rotate: "0deg",
};

const HEX8 = /^#[0-9a-f]{8}$/i;
const ANGLE = /^(-?\d*\.?\d+)deg$/;

/** Same kind on both ends, so a blend between them exists. */
export function blendable(from: Animatable, to: Animatable): boolean {
  if (typeof from === "number" && typeof to === "number") return true;
  if (typeof from !== "string" || typeof to !== "string") return false;
  return (HEX8.test(from) && HEX8.test(to)) || (ANGLE.test(from) && ANGLE.test(to));
}

function channels(hex: string): number[] {
  return [1, 3, 5, 7].map((i) => Number.parseInt(hex.slice(i, i + 2), 16));
}

const hex2 = (n: number) => Math.round(Math.min(255, Math.max(0, n))).toString(16).padStart(2, "0");

/**
 * The value at progress t (0..1, already eased), matching what
 * `Animated.interpolate` paints: linear in each number and each rgba channel.
 */
export function blend(from: Animatable, to: Animatable, t: number): Animatable {
  if (typeof from === "number" && typeof to === "number") return from + (to - from) * t;
  if (typeof from === "string" && typeof to === "string") {
    if (HEX8.test(from) && HEX8.test(to)) {
      const [a, b] = [channels(from), channels(to)];
      return `#${a.map((c, i) => hex2(c + (b[i]! - c) * t)).join("")}`;
    }
    const [fa, ta] = [ANGLE.exec(from), ANGLE.exec(to)];
    if (fa && ta) return `${Number(fa[1]) + (Number(ta[1]) - Number(fa[1])) * t}deg`;
  }
  return t < 1 ? from : to;
}

type TransformOps = ReadonlyArray<Readonly<Record<string, unknown>>>;

/**
 * Transform tracks. As in CSS, a transform going to or from "none" runs
 * against identity ops; a change of op structure (translateX -> scale at
 * one index) has no blend and snaps.
 */
function transformTracks(
  ops: TransformOps,
  transition: ResolvedTransition,
  previous: ReadonlySet<string>,
  wasNone: boolean,
): Track[] {
  const before = [...previous].filter((k) => k.startsWith("transform."));
  const axis = (key: string) => key.split(".")[2]!;
  if (ops.length === 0) {
    return before.filter((k) => axis(k) in IDENTITY).map((key) => ({ key, target: IDENTITY[axis(key)]!, transition }));
  }
  const tracks: Track[] = [];
  ops.forEach((op, i) => {
    for (const [name, target] of Object.entries(op)) {
      if (typeof target !== "number" && typeof target !== "string") continue;
      const fromNone = wasNone && name in IDENTITY;
      tracks.push({ key: `transform.${i}.${name}`, target, transition, ...(fromNone ? { enter: IDENTITY[name]! } : {}) });
    }
  });
  return tracks;
}

/**
 * One track per transitioned value present in the style.
 * @param previous keys tracked last render
 * @param transformWasNone the last committed style had no transform. Not
 *   "no transform track": the driver's map also empties on a StrictMode
 *   remount or when the driver is switched back on, and those mustn't replay
 *   a transform from identity. False on the first render, which never animates.
 */
export function planTracks(
  style: Readonly<Record<string, unknown>>,
  transitions: readonly ResolvedTransition[],
  previous: ReadonlySet<string> = new Set(),
  transformWasNone = false,
): Track[] {
  const tracks: Track[] = [];
  for (const transition of transitions) {
    if (transition.property === "transform") {
      tracks.push(...transformTracks((style.transform ?? []) as TransformOps, transition, previous, transformWasNone));
      continue;
    }
    const target = style[transition.property];
    if (typeof target === "number" || typeof target === "string") {
      tracks.push({ key: transition.property, target, transition });
    }
  }
  return tracks;
}

/** Writes per-track values back into a style; transform ops go by index. */
export function applyTracks<V>(
  style: Readonly<Record<string, unknown>>,
  values: ReadonlyMap<string, V>,
): Record<string, unknown> {
  let out: Record<string, unknown> = { ...style };
  for (const [key, value] of values) {
    if (!key.startsWith("transform.")) {
      out = { ...out, [key]: value };
      continue;
    }
    const [, index, axis] = key.split(".") as [string, string, string];
    const ops = [...((out.transform ?? []) as TransformOps)];
    ops[Number(index)] = { ...ops[Number(index)], [axis]: value };
    out = { ...out, transform: ops };
  }
  return out;
}
