/**
 * The portable subset (ADR-0001 D1): every property a recipe may use outside
 * a `web` block, with the values it takes. This table is the single source
 * for the portability classifier and, later, the native lowering and the
 * format-2 JSON Schema. Adding a property is a two-way door, but every
 * native target must then map it: each addition needs a reason.
 *
 * Values are only admitted where web and React Native agree on them. A value
 * valid in CSS but with no RN equivalent (or a different meaning) is left
 * out, so it's reported instead of silently rendering differently.
 */
import { NATIVE_KEYFRAMES } from "@defied/prism-tokens";

export type ValueKind =
  /** token, px, rem, em, 0; % / auto / negatives only where the property says */
  | "length"
  /** color token, hex, rgb()/rgba(), transparent, currentColor */
  | "color"
  /** unitless number or a token of the property's group */
  | "number"
  /** one of `keywords` */
  | "keyword"
  /** a font token: CSS stacks don't exist on native */
  | "font"
  /** a structured JSON value (D2), or a token / "none" string */
  | "structured";

/** Token groups (tokens package `scales` plus `color`). */
export type TokenGroup =
  | "color"
  | "space"
  | "radius"
  | "text"
  | "control"
  | "focus"
  | "font"
  | "leading"
  | "weight"
  | "shadow"
  | "duration"
  | "easing"
  | "opacity"
  | "z";

export interface PortableProperty {
  kind: ValueKind;
  keywords?: readonly string[];
  /** Extra keywords a length property also accepts (e.g. "none" for max-*). */
  extra?: readonly string[];
  /** Token groups the property takes; defaults per kind (DEFAULT_TOKENS). */
  tokens?: readonly TokenGroup[];
  /** length: accepts N% (RN: box sizes, spacing, insets, flexBasis) */
  percent?: boolean;
  /** length: accepts "auto" */
  auto?: boolean;
  /** length/number: accepts negative values */
  negative?: boolean;
  /** number bounds */
  min?: number;
  max?: number;
  /** number: must be a multiple of step (integers: step 1) */
  step?: number;
}

export const LENGTH_TOKENS: readonly TokenGroup[] = ["space", "radius", "text", "control", "focus"];

export const DEFAULT_TOKENS: Readonly<Record<ValueKind, readonly TokenGroup[]>> = {
  length: LENGTH_TOKENS,
  color: ["color"],
  number: [],
  keyword: [],
  font: ["font"],
  structured: [],
};

const length = (rules: Omit<PortableProperty, "kind"> = {}): PortableProperty => ({ kind: "length", ...rules });
const number = (rules: Omit<PortableProperty, "kind"> = {}): PortableProperty => ({ kind: "number", ...rules });
const keyword = (...keywords: string[]): PortableProperty => ({ kind: "keyword", keywords });
const color: PortableProperty = { kind: "color" };

/** Plain lengths: no %, auto or negatives (borders, radii, gaps, type). */
const plain = length();
/** Box sizes */
const size = length({ percent: true, auto: true });
/** Padding: % of the parent width on both platforms */
const padding = length({ percent: true });
/** Margins and insets: % , auto and negatives */
const offset = length({ percent: true, auto: true, negative: true });

const SIDES = ["Top", "Right", "Bottom", "Left"] as const;
const LOGICAL = ["Inline", "Block", "InlineStart", "InlineEnd", "BlockStart", "BlockEnd"] as const;

function family(prefix: string, suffixes: readonly string[], spec: PortableProperty) {
  return Object.fromEntries(suffixes.map((s) => [`${prefix}${s}`, spec]));
}

export const PORTABLE_PROPERTIES: Readonly<Record<string, PortableProperty>> = {
  // Color, paint
  background: color,
  backgroundColor: color,
  color,
  opacity: number({ min: 0, max: 1, tokens: ["opacity"] }),

  // Border, radius. RN has one borderStyle for all sides and no "none".
  borderWidth: plain,
  borderStyle: keyword("solid", "dashed", "dotted"),
  borderColor: color,
  ...family("border", SIDES.map((s) => `${s}Width`), plain),
  ...family("border", SIDES.map((s) => `${s}Color`), color),
  // Lowered to RN's borderStartWidth / borderEndWidth
  borderInlineStartWidth: plain,
  borderInlineEndWidth: plain,
  borderRadius: plain,
  ...family(
    "border",
    ["TopLeftRadius", "TopRightRadius", "BottomLeftRadius", "BottomRightRadius"],
    plain,
  ),

  // Spacing
  ...family("padding", ["", ...SIDES, ...LOGICAL], padding),
  ...family("margin", ["", ...SIDES, ...LOGICAL], offset),
  gap: plain,
  rowGap: plain,
  columnGap: plain,

  // Sizing
  width: size,
  height: size,
  minWidth: length({ percent: true }),
  minHeight: length({ percent: true }),
  maxWidth: length({ percent: true, extra: ["none"] }),
  maxHeight: length({ percent: true, extra: ["none"] }),

  // Layout (Yoga is flexbox). No `flex` shorthand: `flex: 1` and `flex: 0`
  // mean different things on RN; use flexGrow / flexShrink / flexBasis.
  // No start/end alignment: Yoga lacks them, and they aren't flex-start/end
  // in reversed directions.
  display: keyword("flex", "inline-flex", "block", "inline-block", "none"),
  flexDirection: keyword("row", "row-reverse", "column", "column-reverse"),
  flexWrap: keyword("wrap", "nowrap", "wrap-reverse"),
  flexGrow: number({ min: 0 }),
  flexShrink: number({ min: 0 }),
  flexBasis: size,
  alignItems: keyword("flex-start", "flex-end", "center", "stretch", "baseline"),
  alignSelf: keyword("auto", "flex-start", "flex-end", "center", "stretch", "baseline"),
  alignContent: keyword("flex-start", "flex-end", "center", "stretch", "space-between", "space-around"),
  justifyContent: keyword(
    "flex-start",
    "flex-end",
    "center",
    "space-between",
    "space-around",
    "space-evenly",
  ),
  boxSizing: keyword("border-box", "content-box"),

  // Position, stacking (overlays and scrolling are native components)
  position: keyword("relative", "absolute"),
  top: offset,
  right: offset,
  bottom: offset,
  left: offset,
  inset: offset,
  insetInline: offset,
  insetInlineStart: offset,
  insetInlineEnd: offset,
  insetBlock: offset,
  // RN stores zIndex as a 32-bit int: larger values wrap around
  zIndex: number({ min: -2147483648, max: 2147483647, step: 1, tokens: ["z"] }),
  overflow: keyword("hidden", "visible"),
  pointerEvents: keyword("none", "auto"),

  // Typography. RN's textAlign has no start/end.
  fontFamily: { kind: "font" },
  fontSize: length({ tokens: ["text"] }),
  fontWeight: number({ min: 100, max: 900, step: 100, tokens: ["weight"] }),
  fontStyle: keyword("normal", "italic"),
  lineHeight: number({ min: 0, tokens: ["leading"] }),
  letterSpacing: length({ negative: true }),
  textAlign: keyword("left", "right", "center", "justify"),
  textTransform: keyword("none", "uppercase", "lowercase", "capitalize"),
  textDecorationLine: keyword("none", "underline", "line-through"),

  // Effects, transform, motion (D2 structured values)
  boxShadow: { kind: "structured", tokens: ["shadow"] },
  outline: { kind: "structured" },
  outlineOffset: plain,
  transform: { kind: "structured" },
  transformOrigin: keyword("center", "top", "bottom", "left", "right", "top left", "top right", "bottom left", "bottom right"),
  transition: { kind: "structured" },
  animation: { kind: "structured" },
};

/**
 * Why a CSS property that looks portable isn't: shown instead of the
 * generic "web-only property".
 */
export const NOT_PORTABLE_BECAUSE: Readonly<Record<string, string>> = {
  flex: "flex shorthand means something else on native; use flexGrow / flexShrink / flexBasis",
  ...Object.fromEntries(SIDES.map((s) => [`border${s}Style`, "native has one borderStyle for all sides"])),
};

/** What D4 lets a portable transition animate: opacity, colors, transform, sizes, spacing. */
export function isAnimatable(property: string): boolean {
  if (!Object.hasOwn(PORTABLE_PROPERTIES, property)) return false;
  const { kind } = PORTABLE_PROPERTIES[property]!;
  return kind === "color" || kind === "length" || property === "opacity" || property === "transform";
}

/**
 * Keyframes with a portable data form (D4): the ones `tokens.native.json`
 * ships as frames (opacity and transform only). The other global keyframes
 * in tokens.css stay web-only.
 */
export const PORTABLE_KEYFRAMES: ReadonlySet<string> = new Set(Object.keys(NATIVE_KEYFRAMES));
