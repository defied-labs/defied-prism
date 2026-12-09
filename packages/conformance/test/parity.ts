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
 * Anything else that differs is a mismatch.
 */
import type { ResolvedStyle } from "@defied/prism-core";

/** Every computed property the mapping below can produce. */
export const PARITY_PROPERTIES = [
  "display",
  "position",
  "boxSizing",
  "alignItems",
  "flexDirection",
  "flexShrink",
  "flexGrow",
  "rowGap",
  "columnGap",
  "width",
  "height",
  "paddingTop",
  "paddingRight",
  "paddingBottom",
  "paddingLeft",
  "borderTopWidth",
  "borderRightWidth",
  "borderBottomWidth",
  "borderLeftWidth",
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
  "transitionProperty",
  "transitionDuration",
  "transitionTimingFunction",
  "transitionDelay",
] as const;

const px = (n: unknown) => (typeof n === "number" ? `${n}px` : String(n));

function rgba(hex: string): string {
  const [r, g, b, a] = [1, 3, 5, 7].map((i) => Number.parseInt(hex.slice(i, i + 2), 16));
  return `rgba(${r}, ${g}, ${b}, ${Number((a! / 255).toFixed(3))})`;
}

const kebab = (p: string) => p.replace(/[A-Z]/g, (c) => `-${c.toLowerCase()}`);
const seconds = (ms: number) => `${ms / 1000}s`;

const SIDES = ["Top", "Right", "Bottom", "Left"];
const CORNERS = ["TopLeft", "TopRight", "BottomLeft", "BottomRight"];

/** One resolved box property as the computed properties it determines. */
function boxToCss(property: string, value: unknown): [string, string][] {
  switch (property) {
    case "padding":
      return SIDES.map((s) => [`padding${s}`, px(value)]);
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
};

/** Properties that are text or motion, compared through `text` / `motion` instead. */
const NOT_BOX = new Set(["color", "fontFamily", "fontSize", "fontWeight", "lineHeight", "letterSpacing", "transition", "animation"]);

/**
 * The computed values the resolver's output implies, by computed property.
 * `declared`: every box property any rule declares for this element.
 */
export function expectedCss(
  style: ResolvedStyle,
  { inFlex, declared }: { inFlex: boolean; declared: ReadonlySet<string> },
): Record<string, string> {
  const out: Record<string, string> = {};
  for (const property of declared) {
    if (NOT_BOX.has(property) || property in style.box) continue;
    const initial = INITIAL[property];
    if (!initial) throw new Error(`parity: no CSS initial value for ${property}; add one to INITIAL`);
    for (const [css, value] of initial) out[css] = value;
  }
  for (const [property, value] of Object.entries(style.box)) {
    for (const [css, expected] of boxToCss(property, value)) {
      out[css] = inFlex && css === "display" ? expected.replace(/^inline-(flex|block)$/, (_m, d) => (d === "flex" ? "flex" : "block")) : expected;
    }
  }
  out.color = rgba(style.text.color);
  out.fontSize = px(style.text.fontSize);
  out.lineHeight = px(style.text.lineHeight * style.text.fontSize);
  out.fontWeight = style.text.fontWeight;
  out.letterSpacing = style.text.letterSpacing === 0 ? "normal" : px(style.text.letterSpacing);
  const transitions = style.motion.transitions;
  if (transitions.length) {
    out.transitionProperty = transitions.map((t) => kebab(t.property)).join(", ");
    out.transitionDuration = transitions.map((t) => seconds(t.duration)).join(", ");
    out.transitionTimingFunction = transitions.map((t) => `cubic-bezier(${t.easing.join(", ")})`).join(", ");
    out.transitionDelay = transitions.map((t) => seconds(t.delay)).join(", ");
  } else {
    out.transitionDuration = "0s";
  }
  return out;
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
 * compiler or the lowering drops still gets compared. Web blocks, parts and
 * _placeholder are left out: they aren't native or aren't this element.
 */
export function declaredProperties(recipe: {
  base: Block;
  slots?: Record<string, Block>;
  variants?: Record<string, Record<string, Block>>;
}): Map<string, Set<string>> {
  const out = new Map<string, Set<string>>();
  const add = (element: string, property: string) =>
    out.set(element, (out.get(element) ?? new Set()).add(property === "background" ? "backgroundColor" : property));
  const walk = (block: Block, element: string) => {
    for (const [key, value] of Object.entries(block)) {
      if (key === "web" || key === "_placeholder" || key.startsWith("part:")) continue;
      if (key.startsWith("slot:")) {
        if (element !== "root" || !isBlock(value)) throw new Error(`parity: unexpected ${key} under ${element}`);
        walk(value, key.slice("slot:".length));
      } else if (key.startsWith("_")) {
        if (isBlock(value)) walk(value, element);
      } else {
        add(element, key);
      }
    }
  };
  walk(recipe.base, "root");
  for (const values of Object.values(recipe.variants ?? {})) for (const block of Object.values(values)) walk(block, "root");
  for (const [slot, block] of Object.entries(recipe.slots ?? {})) walk(block, slot);
  return out;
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
    outline: ["outlineStyle"],
    transition: ["transitionDuration"],
    background: ["backgroundColor"],
  };
  return names[property] ?? [property];
}

const INVISIBLE_LAYER = /^rgba\(\d+, \d+, \d+, 0\) 0px 0px 0px 0px$/;

/**
 * A computed value with encodings that paint nothing removed: Tailwind's
 * shadow utilities stack transparent zero-size ring layers before the shadow.
 */
export function visible(property: string, value: string): string {
  if (property !== "boxShadow" || value === "none") return value;
  const layers = value.split(/,\s*(?![^()]*\))/).filter((layer) => !INVISIBLE_LAYER.test(layer.trim()));
  return layers.length ? layers.join(", ") : "none";
}
