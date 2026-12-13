/**
 * Web vs native parity (ADR-0001 D8 V9): what the native resolver produces
 * for an element, expressed as the CSS computed values a browser reports for
 * the same element, so the two can be compared property by property.
 *
 * Only differences of encoding are normalized away:
 * - color alpha compares within 1/255 (`#rrggbbaa` quantizes it: 0.05
 *   becomes 0x0d = 0.051); RGB channels must be exact
 * - inside a flex container CSS blockifies children, so `inline-flex` on a
 *   child computes as `flex` (the native runtime does the same mapping)
 * - a timing-function keyword (`linear`, `ease`…) is the cubic-bezier() it
 *   names: native has only the curve
 * - a % width is the px it resolves to in the measured container
 * Anything else that differs is a mismatch.
 */
import type { ResolvedAnimation, ResolvedStyle } from "@defied/prism-core";

/** Every computed property the mapping below can produce. */
export const PARITY_PROPERTIES = [
  "display",
  "position",
  "boxSizing",
  "alignItems",
  "justifyContent",
  "flexDirection",
  "flexShrink",
  "flexGrow",
  "flexWrap",
  "alignSelf",
  "rowGap",
  "columnGap",
  "width",
  "height",
  "minHeight",
  "minWidth",
  "maxWidth",
  "marginTop",
  "marginRight",
  "marginBottom",
  "marginLeft",
  "top",
  "right",
  "bottom",
  "left",
  "overflow",
  "pointerEvents",
  "paddingTop",
  "paddingRight",
  "paddingBottom",
  "paddingLeft",
  "borderTopWidth",
  "borderRightWidth",
  "borderBottomWidth",
  "borderLeftWidth",
  "borderTopStyle",
  "borderRightStyle",
  "borderBottomStyle",
  "borderLeftStyle",
  "borderTopColor",
  "borderRightColor",
  "borderBottomColor",
  "borderLeftColor",
  "borderTopLeftRadius",
  "borderTopRightRadius",
  "borderBottomLeftRadius",
  "borderBottomRightRadius",
  "backgroundColor",
  "opacity",
  "transform",
  "boxShadow",
  "outlineStyle",
  "outlineWidth",
  "outlineColor",
  "outlineOffset",
  "color",
  "fontSize",
  "lineHeight",
  "fontWeight",
  "letterSpacing",
  "textDecorationLine",
  "textAlign",
  "textTransform",
  "transitionProperty",
  "transitionDuration",
  "transitionTimingFunction",
  "transitionDelay",
  "animationDuration",
  "animationTimingFunction",
  "animationDelay",
  "animationIterationCount",
  "animationDirection",
  "animationFillMode",
  /** The browser's keyframes for the element's animations (harness.ts) */
  "animationKeyframes",
  /** The color of the element's ::placeholder (harness.ts) */
  "placeholderColor",
] as const;

/**
 * A number as CSS px. Float noise from the resolver's arithmetic (12 x 1.2 =
 * 14.399999999999999) is rounded off at 4 decimals: Chromium serializes
 * computed lengths with at most 6 significant digits, so anything finer is
 * encoding, not a disagreement.
 */
const px = (n: unknown) => (typeof n === "number" ? `${Number(n.toFixed(4))}px` : String(n));

function rgba(hex: string): string {
  const [r, g, b, a] = [1, 3, 5, 7].map((i) => Number.parseInt(hex.slice(i, i + 2), 16));
  return `rgba(${r}, ${g}, ${b}, ${Number((a! / 255).toFixed(3))})`;
}

const kebab = (p: string) => p.replace(/[A-Z]/g, (c) => `-${c.toLowerCase()}`);
const seconds = (ms: number) => `${ms / 1000}s`;

const SIDES = ["Top", "Right", "Bottom", "Left"];
const CORNERS = ["TopLeft", "TopRight", "BottomLeft", "BottomRight"];

/** A % of the containing block's width, in px; other lengths as they are */
/** The size % lengths resolve against: the containing block's width and height, when definite */
export interface Container {
  width?: number;
  height?: number;
}

/** A % of the containing block's width or height, in px; other lengths as they are */
function length(value: unknown, against: number | undefined, axis: string): string {
  if (typeof value !== "string" || !value.endsWith("%")) return px(value);
  if (against === undefined) throw new Error(`parity: ${value} needs the containing block's ${axis}`);
  return px((against * Number.parseFloat(value)) / 100);
}

/** Transform ops as the CSS functions they stand for */
function transformCss(ops: readonly Record<string, number | string>[]): string {
  if (ops.length === 0) return "none";
  return ops
    .map((op) => {
      const [[fn, v]] = Object.entries(op) as [[string, number | string]];
      if (fn === "rotate" && typeof v === "string") return `rotate(${v})`;
      if ((fn === "translateX" || fn === "translateY") && typeof v === "number") return `${fn}(${v}px)`;
      if (fn === "scale" || fn === "scaleX" || fn === "scaleY") return `${fn}(${v})`;
      throw new Error(`parity: map transform ${JSON.stringify(op)} before using it`);
    })
    .join(" ");
}

/** One resolved box property as the computed properties it determines. */
function boxToCss(property: string, value: unknown, container: Container = {}): [string, string][] {
  switch (property) {
    case "padding":
      return SIDES.map((s) => [`padding${s}`, px(value)]);
    case "paddingInline":
      return [["paddingLeft", px(value)], ["paddingRight", px(value)]];
    case "paddingBlock":
      return [["paddingTop", px(value)], ["paddingBottom", px(value)]];
    case "margin":
      return SIDES.map((s) => [`margin${s}`, px(value)]);
    case "marginInline":
      return [["marginLeft", px(value)], ["marginRight", px(value)]];
    case "marginBlock":
      return [["marginTop", px(value)], ["marginBottom", px(value)]];
    case "inset":
      return SIDES.map((s) => [s.toLowerCase(), px(value)]);
    case "borderStyle":
      return SIDES.map((s) => [`border${s}Style`, String(value)]);
    case "borderColor":
      return SIDES.map((s) => [`border${s}Color`, rgba(value as string)]);
    case "borderTopColor":
    case "borderRightColor":
    case "borderBottomColor":
    case "borderLeftColor":
      return [[property, rgba(value as string)]];
    case "width":
    case "minWidth":
    case "maxWidth":
      return [[property, length(value, container.width, "width")]];
    // auto: the element's size comes from layout (content, or a stretching
    // parent), so the px the browser reports isn't a declared value
    case "height":
      return value === "auto" ? [] : [[property, length(value, container.height, "height")]];
    case "minHeight":
    case "maxHeight":
      return [[property, length(value, container.height, "height")]];
    // Chromium (159) computes flex-start/flex-end as flow-start/flow-end;
    // the mapping is one to one (start and end keep their names)
    case "alignItems":
    case "alignSelf":
    case "justifyContent":
      return [[property, String(value).replace(/^flex-(start|end)$/, "flow-$1")]];
    case "borderWidth":
      return SIDES.map((s) => [`border${s}Width`, px(value)]);
    case "borderRadius":
      return CORNERS.map((c) => [`border${c}Radius`, px(value)]);
    case "gap":
      return [["rowGap", px(value)], ["columnGap", px(value)]];
    case "backgroundColor":
      return [["backgroundColor", rgba(value as string)]];
    case "transform": {
      const ops = value as Record<string, number | string>[];
      if (ops.length === 0) return [["transform", "none"]];
      if (ops.length === 1 && typeof ops[0]!.translateX === "number") {
        return [["transform", `matrix(1, 0, 0, 1, ${ops[0]!.translateX}, 0)`]];
      }
      throw new Error(`parity: map transform ${JSON.stringify(ops)} before using it`);
    }
    case "boxShadow": {
      const layers = value as { x: number; y: number; blur: number; spread: number; color: string }[];
      const css = layers.map((l) => `${rgba(l.color)} ${l.x}px ${l.y}px ${l.blur}px ${l.spread}px`).join(", ");
      return [["boxShadow", css || "none"]];
    }
    case "outline": {
      const o = value as { width: number; style: string; color: string } | null;
      return o
        ? [["outlineStyle", o.style], ["outlineWidth", px(o.width)], ["outlineColor", rgba(o.color)]]
        : [["outlineStyle", "none"]];
    }
    default:
      return [[property, typeof value === "number" && property !== "opacity" && !/^flex(Grow|Shrink)$/.test(property) ? px(value) : String(value)]];
  }
}

/**
 * CSS initial values, for a property some rule declares on the element but
 * no rule sets in this combination: native renders its own default then, and
 * must match. A declared property missing here throws, so nothing is skipped.
 */
const INITIAL: Record<string, [string, string][]> = {
  opacity: [["opacity", "1"]],
  transform: [["transform", "none"]],
  backgroundColor: [["backgroundColor", "rgba(0, 0, 0, 0)"]],
  boxShadow: [["boxShadow", "none"]],
  outline: [["outlineStyle", "none"]],
  outlineOffset: [["outlineOffset", "0px"]],
  flexDirection: [["flexDirection", "row"]],
  flexWrap: [["flexWrap", "nowrap"]],
  // normal: a flex container stretches its items, as Yoga's default does
  alignItems: [["alignItems", "normal"]],
  // normal: 0 in a flex container; a gap declared on the element sets it after
  columnGap: [["columnGap", "normal"]],
  alignSelf: [["alignSelf", "auto"]],
  margin: SIDES.map((s) => [`margin${s}`, "0px"]),
  marginInline: [["marginLeft", "0px"], ["marginRight", "0px"]],
  marginBlock: [["marginTop", "0px"], ["marginBottom", "0px"]],
  marginTop: [["marginTop", "0px"]],
  marginBottom: [["marginBottom", "0px"]],
  inset: SIDES.map((s) => [s.toLowerCase(), "auto"]),
  overflow: [["overflow", "visible"]],
  pointerEvents: [["pointerEvents", "auto"]],
  maxWidth: [["maxWidth", "none"]],
  // auto: both size the element to its content; the px that comes out is
  // layout, not a declared value, so there is nothing to compare
  width: [],
};

/** Properties that are text or motion, compared through `text` / `motion` instead. */
const NOT_BOX = new Set([
  "color",
  "fontFamily",
  "fontSize",
  "fontWeight",
  "lineHeight",
  "letterSpacing",
  "textDecorationLine",
  "textAlign",
  "textTransform",
  "transition",
  "animation",
]);

/**
 * An animation's frames as harness.ts reads them from the browser. As in CSS,
 * a missing first or last frame is the element's own value.
 */
function framesCss(a: ResolvedAnimation, box: ResolvedStyle["box"]): string {
  const own: Record<string, string> = {
    opacity: String(box.opacity ?? 1),
    transform: transformCss((box.transform as Record<string, number | string>[] | undefined) ?? []),
  };
  const frames = [...a.keyframes].sort((x, y) => x.offset - y.offset);
  const animated = [...new Set(frames.flatMap((f) => Object.keys(f).filter((k) => k !== "offset")))].sort();
  const at = (offset: number) => frames.find((f) => f.offset === offset);
  const all = [...(at(0) ? [] : [{ offset: 0 }]), ...frames, ...(at(1) ? [] : [{ offset: 1 }])];
  return all
    .flatMap((f) =>
      animated
        .filter((p) => p in f || f.offset === 0 || f.offset === 1)
        .map((p) => {
          const v = (f as unknown as Record<string, unknown>)[p];
          if (v === undefined) return `${f.offset} ${p} ${own[p]}`;
          return `${f.offset} ${p} ${p === "transform" ? transformCss(v as Record<string, number | string>[]) : String(v)}`;
        }),
    )
    .join("; ");
}

/**
 * Over before the page is read: no delay left, no active duration (reduced
 * motion's 0ms duration tokens) and no fill holding a frame afterwards. CSS
 * no longer lists such an animation (getAnimations() drops it), and the
 * native driver writes nothing for it: neither has frames to show.
 */
const over = (a: ResolvedAnimation) =>
  a.delay <= 0 && (a.duration === 0 || a.iterations === 0) && (a.fill === "none" || a.fill === "backwards");

function animationsCss(animations: readonly ResolvedAnimation[], box: ResolvedStyle["box"]): Record<string, string> {
  if (animations.length === 0) return { animationDuration: "0s", animationKeyframes: "" };
  const list = (f: (a: ResolvedAnimation) => string) => animations.map(f).join(", ");
  return {
    animationDuration: list((a) => seconds(a.duration)),
    animationTimingFunction: list((a) => `cubic-bezier(${a.easing.join(", ")})`),
    animationDelay: list((a) => seconds(a.delay)),
    animationIterationCount: list((a) => String(a.iterations)),
    animationDirection: list((a) => a.direction),
    animationFillMode: list((a) => a.fill),
    animationKeyframes: animations
      .filter((a) => !over(a))
      .map((a) => framesCss(a, box))
      .join(" | "),
  };
}

/**
 * The computed values the resolver's output implies, by computed property.
 * `declared`: every property any rule declares for this element.
 * `container`: the containing block's px size, which % lengths resolve against.
 * `paintsText`: false for an element with no text of its own (see below).
 */
export function expectedCss(
  style: ResolvedStyle,
  {
    inFlex,
    declared,
    container,
    paintsText = true,
  }: { inFlex: boolean; declared: ReadonlySet<string>; container?: Container; paintsText?: boolean },
): Record<string, string> {
  const out: Record<string, string> = {};
  for (const property of declared) {
    if (NOT_BOX.has(property) || property in style.box) continue;
    const initial = INITIAL[property];
    if (!initial) throw new Error(`parity: no CSS initial value for ${property}; add one to INITIAL`);
    for (const [css, value] of initial) out[css] = value;
  }
  for (const [property, value] of Object.entries(style.box)) {
    for (const [css, expected] of boxToCss(property, value, container)) {
      out[css] = inFlex && css === "display" ? expected.replace(/^inline-(flex|block)$/, (_m, d) => (d === "flex" ? "flex" : "block")) : expected;
    }
  }
  // An element that paints no text (an <hr>, a radio <input>) can't show
  // inherited text, and form controls and <hr> take UA text styles that
  // native has no counterpart for: only what it declares itself is compared
  const text = (property: string) => paintsText || declared.has(property);
  if (text("color")) out.color = rgba(style.text.color);
  if (text("fontSize")) out.fontSize = px(style.text.fontSize);
  if (text("lineHeight")) out.lineHeight = px(style.text.lineHeight * style.text.fontSize);
  if (text("fontWeight")) out.fontWeight = style.text.fontWeight;
  if (text("letterSpacing")) out.letterSpacing = style.text.letterSpacing === 0 ? "normal" : px(style.text.letterSpacing);
  // CSS doesn't inherit the computed value (it paints the decoration across
  // descendants instead), so it's compared where it's declared
  if (declared.has("textDecorationLine")) out.textDecorationLine = style.text.textDecorationLine ?? "none";
  // Both inherit; CSS's initial text-align is "start", which native has no
  // name for, so they're compared wherever native has a value
  if (style.text.textAlign) out.textAlign = style.text.textAlign;
  if (style.text.textTransform) out.textTransform = style.text.textTransform;
  if (style.placeholderColor) out.placeholderColor = rgba(style.placeholderColor);
  const transitions = style.motion.transitions;
  if (transitions.length) {
    out.transitionProperty = transitions.map((t) => kebab(t.property)).join(", ");
    out.transitionDuration = transitions.map((t) => seconds(t.duration)).join(", ");
    out.transitionTimingFunction = transitions.map((t) => `cubic-bezier(${t.easing.join(", ")})`).join(", ");
    out.transitionDelay = transitions.map((t) => seconds(t.delay)).join(", ");
  } else {
    out.transitionDuration = "0s";
  }
  if (declared.has("animation")) Object.assign(out, animationsCss(style.motion.animations, style.box));
  return { ...out, ...clamped(out, "width", "minWidth", "maxWidth"), ...clamped(out, "height", "minHeight", "maxHeight") };
}

/**
 * The used size, which is what the browser reports for a rendered box's
 * width and height: the declared one held between its min and max, as Yoga
 * holds it too. Only px values clamp (none, auto and the like stay).
 */
function clamped(out: Record<string, string>, size: string, min: string, max: string): Record<string, string> {
  const n = (v: string | undefined) => (v !== undefined && /^-?[\d.]+px$/.test(v) ? Number.parseFloat(v) : undefined);
  const value = n(out[size]);
  if (value === undefined) return {};
  const [lo, hi] = [n(out[min]) ?? Number.NEGATIVE_INFINITY, n(out[max]) ?? Number.POSITIVE_INFINITY];
  const used = Math.max(lo, Math.min(value, hi));
  return used === value ? {} : { [size]: px(used) };
}

/** All rgba(…) in a string, as numbers. */
function colors(value: string): number[][] {
  return [...value.matchAll(/rgba\(([^)]+)\)/g)].map((m) => m[1]!.split(",").map(Number));
}

/** Equal, allowing 1/255 on color alpha only. */
export function sameValue(expected: string, actual: string): boolean {
  if (expected === actual) return true;
  const strip = (v: string) => v.replace(/rgba\([^)]+\)/g, "C");
  if (strip(expected) !== strip(actual)) return false;
  const [e, a] = [colors(expected), colors(actual)];
  return e.every((ce, i) =>
    ce.every((v, j) => (j === 3 ? Math.abs(v - a[i]![j]!) <= 1 / 255 + 1e-9 : v === a[i]![j])),
  );
}

type Block = Record<string, unknown>;
const isBlock = (v: unknown): v is Block => typeof v === "object" && v !== null && !Array.isArray(v);

/**
 * Element -> every property the recipe declares for it, read straight from
 * the authored recipe with its own walk (not the compiler's), so a rule the
 * compiler or the lowering drops still gets compared. A part is its own
 * element, named after it ("part:spinner" -> "spinner"). Web blocks and
 * _placeholder are left out: they aren't native or aren't this element.
 */
export function declaredProperties(recipe: AuthoredRecipe): Map<string, Set<string>> {
  const out = new Map<string, Set<string>>();
  eachDeclaration(recipe, (element, property) =>
    out.set(element, (out.get(element) ?? new Set()).add(property === "background" ? "backgroundColor" : property)),
  );
  return out;
}

type AuthoredRecipe = { base: Block; slots?: Record<string, Block>; variants?: Record<string, Record<string, Block>> };

/** The margin sides (LTR) each margin property sets */
const MARGIN_SIDES: Record<string, readonly string[]> = {
  margin: ["marginTop", "marginRight", "marginBottom", "marginLeft"],
  marginInline: ["marginLeft", "marginRight"],
  marginBlock: ["marginTop", "marginBottom"],
  marginInlineStart: ["marginLeft"],
  marginInlineEnd: ["marginRight"],
  marginBlockStart: ["marginTop"],
  marginBlockEnd: ["marginBottom"],
  marginTop: ["marginTop"],
  marginRight: ["marginRight"],
  marginBottom: ["marginBottom"],
  marginLeft: ["marginLeft"],
};

/**
 * "<element>.<marginSide>" for every margin side the recipe sets to auto
 * somewhere. A native auto margin is only checked against the browser's
 * layout (it centers), so one the recipe never asks for, which a layout
 * without free space hides, must be reported on its own.
 */
export function autoMargins(recipe: AuthoredRecipe): Set<string> {
  const out = new Set<string>();
  eachDeclaration(recipe, (element, property, value) => {
    if (value !== "auto") return;
    for (const side of MARGIN_SIDES[property] ?? []) out.add(`${element}.${side}`);
  });
  return out;
}

/** Every declaration the authored recipe makes, by element (the walk declaredProperties describes) */
function eachDeclaration(recipe: AuthoredRecipe, visit: (element: string, property: string, value: unknown) => void): void {
  const walk = (block: Block, element: string) => {
    for (const [key, value] of Object.entries(block)) {
      if (key === "web" || key === "_placeholder") continue;
      if (key.startsWith("part:")) {
        if (!isBlock(value)) throw new Error(`parity: ${key} isn't a block`);
        walk(value, key.slice("part:".length));
      } else if (key.startsWith("slot:")) {
        if (element !== "root" || !isBlock(value)) throw new Error(`parity: unexpected ${key} under ${element}`);
        walk(value, key.slice("slot:".length));
      } else if (key.startsWith("_")) {
        if (isBlock(value)) walk(value, element);
      } else {
        visit(element, key, value);
      }
    }
  };
  walk(recipe.base, "root");
  for (const values of Object.values(recipe.variants ?? {})) for (const block of Object.values(values)) walk(block, "root");
  for (const [slot, block] of Object.entries(recipe.slots ?? {})) walk(block, slot);
}

/** Declared properties no computed value can check, and why */
export const NOT_COMPARED: Record<string, string> = {
  fontFamily: "native renders the platform font (the token is null); the CSS stack names fonts native doesn't load",
};

/** The computed properties a declared property is checked through */
export function comparedAs(property: string): string[] {
  if (Object.hasOwn(NOT_COMPARED, property)) return [];
  const names: Record<string, string[]> = {
    padding: ["paddingTop"],
    borderWidth: ["borderTopWidth"],
    borderRadius: ["borderTopLeftRadius"],
    gap: ["rowGap"],
    paddingInline: ["paddingLeft"],
    paddingBlock: ["paddingTop"],
    margin: ["marginTop"],
    marginInline: ["marginLeft"],
    marginBlock: ["marginTop"],
    inset: ["top"],
    borderColor: ["borderTopColor"],
    borderStyle: ["borderTopStyle"],
    animation: ["animationDuration", "animationKeyframes"],
    outline: ["outlineStyle"],
    transition: ["transitionDuration"],
    background: ["backgroundColor"],
  };
  return names[property] ?? [property];
}

/** The curves CSS timing keywords name */
const TIMING_KEYWORDS: Record<string, string> = {
  linear: "0, 0, 1, 1",
  ease: "0.25, 0.1, 0.25, 1",
  "ease-in": "0.42, 0, 1, 1",
  "ease-out": "0, 0, 0.58, 1",
  "ease-in-out": "0.42, 0, 0.58, 1",
};

const INVISIBLE_LAYER = /^rgba\(\d+, \d+, \d+, 0\) 0px 0px 0px 0px$/;

/**
 * A computed value with encodings that paint nothing removed: Tailwind's
 * shadow utilities stack transparent zero-size ring layers before the shadow.
 */
export function visible(property: string, value: string): string {
  if (property === "transitionTimingFunction" || property === "animationTimingFunction") {
    return value.replace(/\b(linear|ease-in-out|ease-in|ease-out|ease)\b(?![-(])/g, (k) => `cubic-bezier(${TIMING_KEYWORDS[k]})`);
  }
  if (property !== "boxShadow" || value === "none") return value;
  const layers = value.split(/,\s*(?![^()]*\))/).filter((layer) => !INVISIBLE_LAYER.test(layer.trim()));
  return layers.length ? layers.join(", ") : "none";
}
