/**
 * Structured values (ADR-0001 D2, Contracts §2): the five compound CSS
 * syntaxes as JSON, so non-CSS generators (React Native, later Dart/Swift)
 * read data instead of parsing CSS. Web targets serialize them back to
 * exactly the format-1 string (R6), so web output doesn't change.
 */

export type Bezier = [number, number, number, number];

export interface TransitionSpec {
  /** camelCase property */
  property: string;
  duration: string;
  easing?: string | Bezier;
  delay?: string;
}

export interface AnimationSpec {
  /** Global keyframes name without the prism- prefix, e.g. "spin" */
  keyframes: string;
  duration: string;
  easing?: string | Bezier;
  delay?: string;
  iterations?: number | "infinite";
  direction?: "normal" | "reverse" | "alternate" | "alternate-reverse";
  fill?: "none" | "forwards" | "backwards" | "both";
}

export interface ShadowLayer {
  x: string;
  y: string;
  blur: string;
  spread?: string;
  color: string;
}

export interface OutlineSpec {
  width: string;
  style: "solid" | "dashed" | "dotted" | "none";
  color: string;
}

export type TransformOp =
  | { translateX: string }
  | { translateY: string }
  | { scale: number }
  | { scaleX: number }
  | { scaleY: number }
  | { rotate: string };

export type StructuredValue =
  | TransitionSpec[]
  | AnimationSpec[]
  | ShadowLayer[]
  | OutlineSpec
  | TransformOp[];

/** Properties that accept a structured value (any other takes a string). */
export const STRUCTURED_PROPERTIES = new Set([
  "transition",
  "animation",
  "boxShadow",
  "outline",
  "transform",
]);

const kebab = (property: string) => property.replace(/[A-Z]/g, (c) => `-${c.toLowerCase()}`);

type Obj = Record<string, unknown>;

/** Rejects fields the spec doesn't define, e.g. `inset` (inset shadows are web-only, D1). */
function only(at: string, item: Obj, allowed: readonly string[]): Obj {
  const unknown = Object.keys(item).filter((key) => !allowed.includes(key));
  if (unknown.length) {
    throw new Error(`[prism] ${at} has unknown field "${unknown[0]}"; expected ${allowed.join(", ")}.`);
  }
  return item;
}

/** `allowed` omitted: the caller checks the keys itself (transform ops). */
function list(property: string, value: unknown, allowed?: readonly string[]): Obj[] {
  if (!Array.isArray(value) || value.length === 0) {
    throw new Error(`[prism] ${property} must be an array of one or more entries.`);
  }
  return value.map((item, i) => {
    if (typeof item !== "object" || item === null || Array.isArray(item)) {
      throw new Error(`[prism] ${property}[${i}] must be an object.`);
    }
    return allowed ? only(`${property}[${i}]`, item as Obj, allowed) : (item as Obj);
  });
}

function str(at: string, value: unknown, optional = false): string | undefined {
  if (value === undefined && optional) return undefined;
  if (typeof value !== "string" || value.trim() === "") {
    throw new Error(`[prism] ${at} must be a non-empty string.`);
  }
  return value;
}

function easing(at: string, value: unknown): string | undefined {
  if (value === undefined) return undefined;
  if (Array.isArray(value)) {
    // x1 and x2 outside [0, 1] are invalid CSS and throw in RN's bezier()
    const finite = value.every((n) => typeof n === "number" && Number.isFinite(n));
    if (value.length !== 4 || !finite || value[0] < 0 || value[0] > 1 || value[2] < 0 || value[2] > 1) {
      throw new Error(`[prism] ${at} must be a token, a keyword or four bezier numbers.`);
    }
    return `cubic-bezier(${value.join(", ")})`;
  }
  return str(at, value);
}

const join = (...parts: (string | number | undefined)[]) =>
  parts.filter((p) => p !== undefined).join(" ");

function transition(value: unknown): string {
  return list("transition", value, ["property", "duration", "easing", "delay"])
    .map((t, i) =>
      join(
        kebab(str(`transition[${i}].property`, t.property)!),
        str(`transition[${i}].duration`, t.duration),
        easing(`transition[${i}].easing`, t.easing),
        str(`transition[${i}].delay`, t.delay, true),
      ),
    )
    .join(", ");
}

const DIRECTIONS = ["normal", "reverse", "alternate", "alternate-reverse"];
const FILLS = ["none", "forwards", "backwards", "both"];

/** A keyword field: anything else could smuggle extra CSS into the shorthand. */
function oneOf(at: string, value: unknown, allowed: readonly string[]): string | undefined {
  if (value === undefined) return undefined;
  if (typeof value !== "string" || !allowed.includes(value)) {
    throw new Error(`[prism] ${at} must be one of ${allowed.join(", ")}.`);
  }
  return value;
}

function animation(value: unknown): string {
  return list("animation", value, ["keyframes", "duration", "easing", "delay", "iterations", "direction", "fill"])
    .map((a, i) => {
      const iterations = a.iterations;
      const count = typeof iterations === "number" && Number.isFinite(iterations) && iterations > 0;
      if (iterations !== undefined && iterations !== "infinite" && !count) {
        throw new Error(`[prism] animation[${i}].iterations must be a positive number or "infinite".`);
      }
      return join(
        `prism-${str(`animation[${i}].keyframes`, a.keyframes)}`,
        str(`animation[${i}].duration`, a.duration),
        easing(`animation[${i}].easing`, a.easing),
        str(`animation[${i}].delay`, a.delay, true),
        iterations as string | number | undefined,
        oneOf(`animation[${i}].direction`, a.direction, DIRECTIONS),
        oneOf(`animation[${i}].fill`, a.fill, FILLS),
      );
    })
    .join(", ");
}

function boxShadow(value: unknown): string {
  return list("boxShadow", value, ["x", "y", "blur", "spread", "color"])
    .map((s, i) =>
      join(
        str(`boxShadow[${i}].x`, s.x),
        str(`boxShadow[${i}].y`, s.y),
        str(`boxShadow[${i}].blur`, s.blur),
        str(`boxShadow[${i}].spread`, s.spread, true),
        str(`boxShadow[${i}].color`, s.color),
      ),
    )
    .join(", ");
}

function outline(value: unknown): string {
  if (typeof value !== "object" || value === null || Array.isArray(value)) {
    throw new Error(`[prism] outline must be an object { width, style, color }.`);
  }
  const o = only("outline", value as Obj, ["width", "style", "color"]);
  return join(str("outline.width", o.width), str("outline.style", o.style), str("outline.color", o.color));
}

const TRANSFORM_OPS: Record<string, "length" | "number" | "angle"> = {
  translateX: "length",
  translateY: "length",
  scale: "number",
  scaleX: "number",
  scaleY: "number",
  rotate: "angle",
};

function transform(value: unknown): string {
  return list("transform", value)
    .map((op, i) => {
      const keys = Object.keys(op);
      if (keys.length !== 1) throw new Error(`[prism] transform[${i}] must have exactly one operation.`);
      const name = keys[0]!;
      const kind = TRANSFORM_OPS[name];
      if (!kind) throw new Error(`[prism] transform[${i}]: unknown operation "${name}".`);
      const arg = op[name];
      if (kind === "number" ? typeof arg !== "number" || !Number.isFinite(arg) : typeof arg !== "string") {
        throw new Error(`[prism] transform[${i}].${name} must be a ${kind === "number" ? "number" : "string"}.`);
      }
      return `${name}(${arg})`;
    })
    .join(" ");
}

const SERIALIZERS: Record<string, (value: unknown) => string> = {
  transition,
  animation,
  boxShadow,
  outline,
  transform,
};

/** The format-1 CSS string of a structured value; throws on malformed input. */
export function serializeStructured(property: string, value: unknown): string {
  const serialize = SERIALIZERS[property];
  if (!serialize) throw new Error(`[prism] "${property}" takes a string value.`);
  return serialize(value);
}
