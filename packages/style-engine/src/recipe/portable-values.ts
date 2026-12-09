import {
  DEFAULT_TOKENS,
  isAnimatable,
  LENGTH_TOKENS,
  PORTABLE_KEYFRAMES,
  type PortableProperty,
  type TokenGroup,
} from "./portable-properties";
import { serializeStructured } from "./structured";

/**
 * Value checks behind the portability classifier: does a value fit its
 * property's rules on every target? Each returns a reason, or null if the
 * value is portable.
 */

const TOKEN = /^\{([a-z0-9-]+)\.[a-z0-9-]+\}$/;
const NUM = String.raw`(?:\d+(?:\.\d+)?|\.\d+)`;
const LENGTH = new RegExp(`^(-?)${NUM}(px|rem|em|%)$`);
const NUMBER = new RegExp(`^-?${NUM}$`);
const HEX = /^#(?:[0-9a-f]{3}|[0-9a-f]{4}|[0-9a-f]{6}|[0-9a-f]{8})$/i;
// What RN's normalize-colors parses: integer channels, numeric alpha, lowercase.
const CHANNEL = String.raw`\d{1,3}`;
const ALPHA = NUM;
const RGB = new RegExp(
  [
    String.raw`^rgba?\(\s*${CHANNEL}\s*,\s*${CHANNEL}\s*,\s*${CHANNEL}\s*(?:,\s*${ALPHA}\s*)?\)$`,
    String.raw`^rgba?\(\s*${CHANNEL}\s+${CHANNEL}\s+${CHANNEL}\s*(?:\/\s*${ALPHA}\s*)?\)$`,
  ].join("|"),
);
const DURATION = new RegExp(`^${NUM}ms$`);
const ANGLE = new RegExp(`^-?${NUM}deg$`);

/** Outermost CSS-only construct first: it's the one to rewrite. */
function cssBlocker(value: string): string | null {
  if (/\bcolor-mix\(/i.test(value)) return "color-mix()";
  if (/gradient\(/i.test(value)) return "gradient";
  if (/\b(min|max|clamp)\(/i.test(value)) return "min()/max()/clamp()";
  if (/\bcalc\(/i.test(value)) return "calc()";
  if (/\bvar\(/i.test(value)) return "var()";
  if (/\d(vw|vh|dvh|svh|lvh|vmin|vmax)\b/i.test(value)) return "viewport units";
  if (/\b(fit-content|max-content|min-content)\b/i.test(value)) return "intrinsic sizing keyword";
  if (/^(inherit|initial|unset|revert)$/i.test(value)) return "CSS-wide keyword";
  return null;
}

function classifyToken(property: string, value: string, groups: readonly TokenGroup[]): string | null {
  const group = TOKEN.exec(value)![1]!;
  return (groups as readonly string[]).includes(group) ? null : `${property} can't take a ${group} token`;
}

function classifyLength(property: string, value: string, spec: PortableProperty): string | null {
  if (value === "0") return null;
  if (value === "auto") return spec.auto ? null : `${property}: auto`;
  if (spec.extra?.includes(value)) return null;
  const match = LENGTH.exec(value);
  if (!match) return /\s/.test(value) ? "multi-value shorthand" : `unsupported length ${value}`;
  if (match[2] === "%" && !spec.percent) return `${property} doesn't take %`;
  if (match[1] && !spec.negative) return `${property} can't be negative`;
  return null;
}

function classifyNumber(property: string, value: string, spec: PortableProperty): string | null {
  if (!NUMBER.test(value)) return `unsupported number ${value}`;
  const n = Number(value);
  if (n < 0 && !spec.negative && spec.min === undefined) return `${property} can't be negative`;
  if (spec.min !== undefined && n < spec.min) return `${property} below ${spec.min}`;
  if (spec.max !== undefined && n > spec.max) return `${property} above ${spec.max}`;
  if (spec.step !== undefined && n % spec.step !== 0) return `${property} must be a multiple of ${spec.step}`;
  return null;
}

/** A string value against its property's rules (D1). */
export function classifyValue(property: string, value: string, spec: PortableProperty): string | null {
  const blocker = cssBlocker(value);
  if (blocker) return blocker;
  if (TOKEN.test(value)) {
    if (spec.kind === "keyword") return `${property}: ${value}`;
    return classifyToken(property, value, spec.tokens ?? DEFAULT_TOKENS[spec.kind]);
  }
  switch (spec.kind) {
    case "keyword":
      return spec.keywords?.includes(value) ? null : `${property}: ${value}`;
    case "font":
      return "fontFamily must be a font token";
    case "color":
      if (HEX.test(value) || RGB.test(value) || value === "transparent" || value === "currentColor") return null;
      return /\s/.test(value) && !/^[a-z-]+\(/i.test(value) ? "multi-value shorthand" : `unsupported color ${value}`;
    case "number":
      return classifyNumber(property, value, spec);
    case "length":
      return classifyLength(property, value, spec);
    default:
      return `unsupported value ${value}`;
  }
}

// Field rules inside structured values (Contracts §2)
const COLOR: PortableProperty = { kind: "color" };
const SIGNED: PortableProperty = { kind: "length", negative: true, tokens: LENGTH_TOKENS };
const UNSIGNED: PortableProperty = { kind: "length", tokens: LENGTH_TOKENS };
// No "none": RN draws an unknown outlineStyle as solid. Use outline: "none".
const OUTLINE_STYLE: PortableProperty = { kind: "keyword", keywords: ["solid", "dashed", "dotted"] };

type Obj = Record<string, unknown>;

/** First failing field, prefixed with its location: `boxShadow[0].x: calc()`. */
function firstReason(checks: [string, string | null][]): string | null {
  const failed = checks.find(([, reason]) => reason !== null);
  return failed ? `${failed[0]}: ${failed[1]}` : null;
}

function field(at: string, value: unknown, spec: PortableProperty): [string, string | null] {
  const name = at.slice(at.lastIndexOf(".") + 1);
  return [at, typeof value === "string" ? classifyValue(name, value.trim(), spec) : null];
}

function duration(at: string, value: unknown): [string, string | null] {
  if (value === undefined) return [at, null];
  const v = String(value).trim();
  if (TOKEN.test(v)) return [at, classifyToken("duration", v, ["duration"])];
  return [at, cssBlocker(v) ?? (DURATION.test(v) ? null : `durations are ms or a duration token, got ${v}`)];
}

function easing(at: string, value: unknown): [string, string | null] {
  if (value === undefined || Array.isArray(value)) return [at, null];
  const v = String(value).trim();
  if (TOKEN.test(v)) return [at, classifyToken("easing", v, ["easing"])];
  return [at, cssBlocker(v) ?? (v === "linear" ? null : `easing ${v}: use linear, a bezier array or an easing token`)];
}

const STRUCTURED_CHECKS: Record<string, (value: unknown) => string | null> = {
  boxShadow: (value) =>
    firstReason(
      (value as Obj[]).flatMap((s, i) => [
        field(`boxShadow[${i}].x`, s.x, SIGNED),
        field(`boxShadow[${i}].y`, s.y, SIGNED),
        field(`boxShadow[${i}].blur`, s.blur, UNSIGNED),
        field(`boxShadow[${i}].spread`, s.spread, SIGNED),
        field(`boxShadow[${i}].color`, s.color, COLOR),
      ]),
    ),
  outline: (value) => {
    const o = value as Obj;
    return firstReason([
      field("outline.width", o.width, UNSIGNED),
      field("outline.style", o.style, OUTLINE_STYLE),
      field("outline.color", o.color, COLOR),
    ]);
  },
  transform: (value) =>
    firstReason(
      (value as Obj[]).map((op, i) => {
        const [name, arg] = Object.entries(op)[0]!;
        const at = `transform[${i}].${name}`;
        if (name === "rotate") {
          const v = String(arg).trim();
          return [at, cssBlocker(v) ?? (ANGLE.test(v) ? null : `rotate takes deg, got ${v}`)];
        }
        if (name.startsWith("translate") && String(arg).trim().endsWith("%")) return [at, "% translation"];
        return name.startsWith("translate") ? field(at, arg, SIGNED) : [at, null];
      }),
    ),
  transition: (value) =>
    firstReason(
      (value as Obj[]).flatMap((t, i) => [
        [`transition[${i}].property`, isAnimatable(String(t.property)) ? null : `${String(t.property)} isn't animatable on native`],
        duration(`transition[${i}].duration`, t.duration),
        easing(`transition[${i}].easing`, t.easing),
        duration(`transition[${i}].delay`, t.delay),
      ]),
    ),
  animation: (value) =>
    firstReason(
      (value as Obj[]).flatMap((a, i) => [
        [`animation[${i}].keyframes`, PORTABLE_KEYFRAMES.has(String(a.keyframes)) ? null : `keyframes ${String(a.keyframes)} are web-only`],
        duration(`animation[${i}].duration`, a.duration),
        easing(`animation[${i}].easing`, a.easing),
        duration(`animation[${i}].delay`, a.delay),
        [`animation[${i}].direction`, a.direction === "alternate-reverse" ? "alternate-reverse is web-only" : null],
        [`animation[${i}].iterations`, typeof a.iterations === "number" && !Number.isInteger(a.iterations) ? "fractional iterations are web-only" : null],
      ]),
    ),
};

/**
 * A structured property (D2): "none", a token string (boxShadow), or a JSON
 * value whose every field is portable. Malformed values throw, exactly as
 * compiling them does.
 */
export function classifyStructured(property: string, value: unknown): string | null {
  if (typeof value === "string") {
    const v = value.trim();
    if (v === "none") return null;
    if (property === "boxShadow" && TOKEN.test(v)) return classifyToken(property, v, ["shadow"]);
    return cssBlocker(v) ?? "needs a structured value";
  }
  serializeStructured(property, value);
  return STRUCTURED_CHECKS[property]!(value);
}
