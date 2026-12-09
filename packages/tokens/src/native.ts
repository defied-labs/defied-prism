/**
 * `tokens.native.json`: every token normalized for platforms without CSS
 * (React Native first). Values are plain numbers and arrays, so a native
 * runtime never parses a CSS string:
 *
 * - lengths: dp numbers, 16 per rem
 * - colors: `#rrggbbaa`
 * - durations: ms numbers
 * - easings: cubic-bezier control points `[x1, y1, x2, y2]`
 * - shadows: layer objects `{ x, y, blur, spread, color }`
 * - leading: a unitless multiplier of the font size (native line heights are
 *   absolute, so the runtime multiplies)
 * - font: `null` means the platform's system font
 * - keyframes: the portable ones, as frames of opacity and transform
 *
 * The build throws on any value it can't normalize, so a new token in a
 * format native doesn't understand fails here, not on a device.
 */
import { themes, scales } from "./tokens";

export const NATIVE_TOKENS_VERSION = 1;

const REM = 16;

function fail(path: string, value: unknown, expected: string): never {
  throw new Error(`[prism] Can't normalize token ${path} ${JSON.stringify(value)} for native: expected ${expected}.`);
}

/** A plain decimal: no hex, exponent, Infinity or empty string (all of which `Number()` accepts). */
const DECIMAL = /^-?(?:\d+|\d*\.\d+)$/;

/** `Number()` for a strict decimal; -0 comes out as 0 (JSON has no -0). */
function decimal(text: string): number | undefined {
  return DECIMAL.test(text) ? Number(text) + 0 : undefined;
}

const LENGTH = /^(-?(?:\d+|\d*\.\d+))(rem|px)?$/;

export function toDp(path: string, value: string): number {
  const m = LENGTH.exec(value.trim());
  if (!m || (m[2] === undefined && Number(m[1]) !== 0)) fail(path, value, "0, px or rem");
  const n = Number(m[1]);
  return (m[2] === "rem" ? n * REM : n) + 0;
}

const HEX = /^#([0-9a-f]{3,4}|[0-9a-f]{6}|[0-9a-f]{8})$/i;
const ALPHA = String.raw`(\d+|\d*\.\d+)(%?)`;
/** rgb(r, g, b[, a]) or rgb(r g b[ / a]): one separator style, as CSS requires. */
const RGB = [
  new RegExp(String.raw`^rgba?\(\s*(\d{1,3})\s*,\s*(\d{1,3})\s*,\s*(\d{1,3})(?:\s*,\s*${ALPHA})?\s*\)$`, "i"),
  new RegExp(String.raw`^rgba?\(\s*(\d{1,3})\s+(\d{1,3})\s+(\d{1,3})(?:\s*/\s*${ALPHA})?\s*\)$`, "i"),
];

const byte = (n: number) => Math.round(n).toString(16).padStart(2, "0");

export function toNativeColor(path: string, value: string): string {
  const v = value.trim();
  const hex = HEX.exec(v)?.[1];
  if (hex) {
    const full = hex.length <= 4 ? [...hex].map((c) => c + c).join("") : hex;
    return `#${full.toLowerCase()}${full.length === 6 ? "ff" : ""}`;
  }
  const m = RGB[0]!.exec(v) ?? RGB[1]!.exec(v);
  if (!m) fail(path, value, "hex or rgb()");
  const channels = [m[1], m[2], m[3]].map(Number);
  const alpha = m[4] === undefined ? 1 : Number(m[4]) / (m[5] ? 100 : 1);
  if (channels.some((c) => c > 255) || alpha > 1) fail(path, value, "channels 0-255 and alpha 0-1");
  return `#${channels.map(byte).join("")}${byte(alpha * 255)}`;
}

export function toMs(path: string, value: string): number {
  const m = /^(\d*\.?\d+)(ms|s)$/.exec(value.trim());
  if (!m) fail(path, value, "ms or s");
  return Number(m[1]) * (m[2] === "s" ? 1000 : 1);
}

export type Bezier = [number, number, number, number];

export function toBezier(path: string, value: string): Bezier {
  if (value.trim() === "linear") return [0, 0, 1, 1];
  const m = /^cubic-bezier\(([^)]+)\)$/.exec(value.trim());
  const points = m?.[1]!.split(",").map((p) => decimal(p.trim()));
  if (!points || points.length !== 4 || points.some((p) => p === undefined)) {
    fail(path, value, "linear or cubic-bezier()");
  }
  if (points[0]! < 0 || points[0]! > 1 || points[2]! < 0 || points[2]! > 1) {
    fail(path, value, "bezier x values in [0, 1]");
  }
  return points as Bezier;
}

export interface NativeShadowLayer {
  x: number;
  y: number;
  blur: number;
  spread: number;
  color: string;
}

/** Splits on commas outside parentheses: "0 1px rgb(0 0 0), 0 2px #000". */
function layers(value: string): string[] {
  const out: string[] = [];
  let depth = 0;
  let start = 0;
  for (let i = 0; i < value.length; i++) {
    const c = value[i];
    if (c === "(") depth++;
    else if (c === ")") depth--;
    else if (c === "," && depth === 0) {
      out.push(value.slice(start, i));
      start = i + 1;
    }
  }
  return [...out, value.slice(start)].map((l) => l.trim());
}

export function toShadow(path: string, value: string): NativeShadowLayer[] {
  return layers(value).map((layer) => {
    const m = /^(\S+)\s+(\S+)\s+(\S+)\s+(\S+)\s+(.+)$/.exec(layer);
    if (!m || /\binset\b/.test(layer)) fail(path, value, "layers of x y blur spread color");
    const [x, y, blur, spread] = [m[1]!, m[2]!, m[3]!, m[4]!].map((n) => toDp(path, n));
    if (blur! < 0) fail(path, value, "a non-negative blur");
    return { x: x!, y: y!, blur: blur!, spread: spread!, color: toNativeColor(path, m[5]!) };
  });
}

function toNumber(path: string, value: string, { step = 0, min = -Infinity, max = Infinity } = {}) {
  const n = decimal(value.trim());
  if (n === undefined || n < min || n > max || (step > 0 && n % step !== 0)) {
    fail(path, value, `a number in [${min}, ${max}]${step > 0 ? ` in steps of ${step}` : ""}`);
  }
  return n;
}

export type NativeTransformOp =
  | { translateX: number | string }
  | { translateY: number | string }
  | { scale: number }
  | { scaleX: number }
  | { scaleY: number }
  | { rotate: string };

export interface NativeFrame {
  /** 0..1, where 0 is `from` and 1 is `to`. */
  offset: number;
  opacity?: number;
  transform?: NativeTransformOp[];
}

/**
 * The portable keyframes, mirroring their `tokens.css` definitions (a test
 * keeps the two equal). As in CSS, a missing first or last frame means "the
 * element's own style": `fade-in` has only offset 0 and ends where the
 * element rests. Translations are dp numbers or a % of the element's own size.
 */
export const NATIVE_KEYFRAMES = {
  spin: [{ offset: 1, transform: [{ rotate: "360deg" }] }],
  "fade-in": [{ offset: 0, opacity: 0 }],
  "fade-out": [{ offset: 1, opacity: 0 }],
  "scale-in": [{ offset: 0, opacity: 0, transform: [{ scale: 0.96 }] }],
  "scale-out": [{ offset: 1, opacity: 0, transform: [{ scale: 0.96 }] }],
  pulse: [{ offset: 0.5, opacity: 0.5 }],
  "pop-in": [
    { offset: 0, transform: [{ scale: 0 }] },
    { offset: 0.6, transform: [{ scale: 1.25 }] },
    { offset: 1, transform: [{ scale: 1 }] },
  ],
  countdown: [
    { offset: 0, transform: [{ scaleX: 1 }] },
    { offset: 1, transform: [{ scaleX: 0 }] },
  ],
} as const satisfies Record<string, readonly NativeFrame[]>;

export type NativeKeyframesName = keyof typeof NATIVE_KEYFRAMES;

type Scales = typeof scales;
type Values<G extends keyof Scales, T> = { [K in keyof Scales[G]]: T };

export interface NativeTokens {
  version: typeof NATIVE_TOKENS_VERSION;
  themes: Record<keyof typeof themes, Record<keyof typeof themes.light, string>>;
  space: Values<"space", number>;
  radius: Values<"radius", number>;
  text: Values<"text", number>;
  control: Values<"control", number>;
  focus: Values<"focus", number>;
  leading: Values<"leading", number>;
  weight: Values<"weight", string>;
  opacity: Values<"opacity", number>;
  z: Values<"z", number>;
  duration: Values<"duration", number>;
  easing: Values<"easing", Bezier>;
  shadow: Values<"shadow", NativeShadowLayer[]>;
  font: Values<"font", string | null>;
  keyframes: typeof NATIVE_KEYFRAMES;
}

function entries(path: string, values: object, convert: (path: string, value: string) => unknown) {
  return Object.fromEntries(
    Object.entries(values).map(([key, value]) => {
      if (typeof value !== "string") fail(`${path}.${key}`, value, "a string");
      return [key, convert(`${path}.${key}`, value)];
    }),
  );
}

function group<G extends keyof Scales, T>(name: G, convert: (path: string, value: string) => T): Values<G, T> {
  return entries(name, scales[name], convert) as Values<G, T>;
}

/**
 * Native font per font token. `null` is the platform's system font (San
 * Francisco, Roboto, Segoe UI): web font stacks like Inter aren't bundled on
 * native, so the system font is the deliberate default (ADR-0001 §8). The
 * monospace face is per platform, so the native runtime picks it. A new font
 * token fails the build until it gets an entry here.
 */
export const NATIVE_FONTS: { readonly [K in keyof Scales["font"]]: string | null } = {
  sans: null,
  mono: null,
};

function toFont(path: string): string | null {
  const key = path.slice("font.".length);
  if (!Object.hasOwn(NATIVE_FONTS, key)) fail(path, scales.font[key as keyof Scales["font"]], "an entry in NATIVE_FONTS");
  return NATIVE_FONTS[key as keyof Scales["font"]];
}

export function buildTokensNative(): NativeTokens {
  return {
    version: NATIVE_TOKENS_VERSION,
    themes: Object.fromEntries(
      Object.entries(themes).map(([theme, colors]) => [theme, entries(`${theme}.color`, colors, toNativeColor)]),
    ) as NativeTokens["themes"],
    space: group("space", toDp),
    radius: group("radius", toDp),
    text: group("text", toDp),
    control: group("control", toDp),
    focus: group("focus", toDp),
    leading: group("leading", (p, v) => toNumber(p, v, { min: 0 })),
    weight: group("weight", (p, v) => String(toNumber(p, v, { step: 100, min: 100, max: 900 }))),
    opacity: group("opacity", (p, v) => toNumber(p, v, { min: 0, max: 1 })),
    z: group("z", (p, v) => toNumber(p, v, { step: 1, min: -(2 ** 31), max: 2 ** 31 - 1 })),
    duration: group("duration", toMs),
    easing: group("easing", toBezier),
    shadow: group("shadow", toShadow),
    font: group("font", toFont),
    keyframes: NATIVE_KEYFRAMES,
  };
}
