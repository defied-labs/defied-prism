/**
 * The resolver (ADR-0001 Contracts §7): pure, deterministic, no platform API.
 * Rules come pre-sorted in CSS cascade order, so for each property the last
 * matching rule wins, as in the browser. Token references, rem, em,
 * currentColor and ratio line heights are resolved here; anything that can't
 * be resolved throws instead of rendering something different from the web.
 */
import { toNativeColor, type Bezier, type NativeTokens } from "@defied/prism-tokens";

import type {
  AnimationSpec,
  InheritedText,
  NativeRecipe,
  NativeValue,
  OutlineSpec,
  ResolvedAnimation,
  ResolvedStyle,
  ResolvedTransition,
  ResolveInput,
  ShadowLayer,
  TransformOp,
  TransitionSpec,
} from "./types";

/**
 * The states a native template may report (D3), named without "_". The
 * web-only ones (`even`, `focusWithin`) have no native source.
 */
export const NATIVE_STATES: ReadonlySet<string> = new Set([
  "hover",
  "hoverAny",
  "active",
  "focus",
  "focusVisible",
  "disabled",
  "ariaDisabled",
  "checked",
  "indeterminate",
  "selected",
  "expanded",
  "current",
  "invalid",
  "open",
  "closed",
  "collapsed",
  "loading",
  "inactive",
  "highlighted",
  "dragging",
  "sliding",
  "entering",
  "exiting",
  "horizontal",
  "vertical",
]);

const REM = 16;
/** CSS `ease`, the initial transition-timing-function */
const EASE: Bezier = [0.25, 0.1, 0.25, 1];
const TOKEN = /^\{([a-z]+)\.([a-z0-9-]+)\}$/;
const LENGTH_GROUPS = new Set(["space", "radius", "text", "control", "focus"]);

interface Ctx {
  tokens: NativeTokens;
  theme: string;
  /** This element's own font size, for em */
  fontSize: number;
  /** This element's own color, for currentColor */
  color: string;
}

function fail(what: string, value: unknown): never {
  throw new Error(`[prism] Can't resolve ${what} ${JSON.stringify(value)} for native.`);
}

function token(value: string): [group: string, name: string] | null {
  const m = TOKEN.exec(value);
  return m ? [m[1]!, m[2]!] : null;
}

function lookup<T>(group: Record<string, T> | undefined, name: string, ref: string): T {
  if (!group || !Object.hasOwn(group, name)) fail("token", ref);
  return group[name]!;
}

/** dp for px/rem/em/0 and length tokens; "%" and "auto" pass through. */
export function resolveLength(value: string, ctx: Pick<Ctx, "tokens" | "fontSize">): number | string {
  const ref = token(value);
  if (ref) {
    if (!LENGTH_GROUPS.has(ref[0])) fail("length", value);
    return lookup(ctx.tokens[ref[0] as "space"] as Record<string, number>, ref[1], value);
  }
  if (value === "auto" || value === "none" || /^-?(\d+|\d*\.\d+)%$/.test(value)) return value;
  const m = /^(-?(?:\d+|\d*\.\d+))(px|rem|em)?$/.exec(value);
  if (!m || (m[2] === undefined && Number(m[1]) !== 0)) fail("length", value);
  const n = Number(m[1]);
  const dp = m[2] === "rem" ? n * REM : m[2] === "em" ? n * ctx.fontSize : n;
  return dp + 0;
}

function absolute(property: string, value: number | string): number {
  if (typeof value !== "number") fail(property, value);
  return value;
}

export function resolveColor(value: string, ctx: Pick<Ctx, "tokens" | "theme" | "color">): string {
  if (value === "transparent") return "#00000000";
  if (value === "currentColor" || value === "currentcolor") return ctx.color;
  const ref = token(value);
  if (ref) {
    if (ref[0] !== "color") fail("color", value);
    return lookup(lookup(ctx.tokens.themes, ctx.theme, `theme ${ctx.theme}`), ref[1], value);
  }
  return toNativeColor("color", value);
}

function resolveNumber(value: string, ctx: Pick<Ctx, "tokens">, groups: readonly string[]): number {
  const ref = token(value);
  if (ref) {
    if (!groups.includes(ref[0])) fail("number", value);
    return lookup(ctx.tokens[ref[0] as "opacity"] as Record<string, number>, ref[1], value);
  }
  if (!/^-?(\d+|\d*\.\d+)$/.test(value)) fail("number", value);
  return Number(value) + 0;
}

function resolveDuration(value: string, ctx: Pick<Ctx, "tokens">): number {
  const ref = token(value);
  if (ref) return lookup(ref[0] === "duration" ? ctx.tokens.duration : undefined, ref[1], value);
  const m = /^(\d+|\d*\.\d+)ms$/.exec(value);
  if (!m) fail("duration", value);
  return Number(m[1]);
}

function resolveEasing(value: string | Bezier | undefined, ctx: Pick<Ctx, "tokens">): Bezier {
  if (value === undefined) return EASE;
  if (Array.isArray(value)) return value;
  if (value === "linear") return [0, 0, 1, 1];
  const ref = token(value);
  if (!ref || ref[0] !== "easing") fail("easing", value);
  return lookup(ctx.tokens.easing, ref[1], value);
}

function resolveTransform(ops: TransformOp[], ctx: Ctx) {
  return ops.map((op) => {
    if ("translateX" in op) return { translateX: resolveLength(op.translateX, ctx) };
    if ("translateY" in op) return { translateY: resolveLength(op.translateY, ctx) };
    return { ...op };
  });
}

function resolveShadow(value: string | ShadowLayer[], ctx: Ctx) {
  if (value === "none") return [];
  if (typeof value === "string") {
    const ref = token(value);
    if (!ref || ref[0] !== "shadow") fail("boxShadow", value);
    return lookup(ctx.tokens.shadow, ref[1], value).map((layer) => ({ ...layer }));
  }
  return value.map((layer) => ({
    x: absolute("boxShadow x", resolveLength(layer.x, ctx)),
    y: absolute("boxShadow y", resolveLength(layer.y, ctx)),
    blur: layer.blur === undefined ? 0 : absolute("boxShadow blur", resolveLength(layer.blur, ctx)),
    spread: layer.spread === undefined ? 0 : absolute("boxShadow spread", resolveLength(layer.spread, ctx)),
    color: resolveColor(layer.color, ctx),
  }));
}

function resolveOutline(spec: OutlineSpec | string, ctx: Ctx) {
  if (spec === "none") return null;
  if (typeof spec === "string") fail("outline", spec);
  return {
    width: absolute("outline width", resolveLength(spec.width, ctx)),
    style: spec.style,
    color: resolveColor(spec.color, ctx),
  };
}

function resolveTransitions(value: TransitionSpec[] | string, ctx: Ctx): ResolvedTransition[] {
  if (value === "none") return [];
  if (typeof value === "string") fail("transition", value);
  return value.map((t) => ({
    property: t.property,
    duration: resolveDuration(t.duration, ctx),
    easing: resolveEasing(t.easing, ctx),
    delay: t.delay === undefined ? 0 : resolveDuration(t.delay, ctx),
  }));
}

function resolveAnimations(value: AnimationSpec[] | string, ctx: Ctx, recipe: NativeRecipe): ResolvedAnimation[] {
  if (value === "none") return [];
  if (typeof value === "string") fail("animation", value);
  return value.map((a) => {
    if (!Object.hasOwn(recipe.keyframes, a.keyframes)) fail("keyframes", a.keyframes);
    return {
      keyframes: recipe.keyframes[a.keyframes]!,
      duration: resolveDuration(a.duration, ctx),
      easing: resolveEasing(a.easing, ctx),
      delay: a.delay === undefined ? 0 : resolveDuration(a.delay, ctx),
      iterations: a.iterations ?? 1,
      direction: a.direction ?? "normal",
      fill: a.fill ?? "none",
    };
  });
}

/** Box values: structured ones by property, strings by what they are. */
function resolveBox(property: string, value: NativeValue, ctx: Ctx): unknown {
  switch (property) {
    case "transform":
      return typeof value === "string" ? (value === "none" ? [] : fail("transform", value)) : resolveTransform(value as TransformOp[], ctx);
    case "boxShadow":
      return resolveShadow(value as string | ShadowLayer[], ctx);
    case "outline":
      return resolveOutline(value as OutlineSpec | string, ctx);
  }
  if (typeof value !== "string") fail(property, value);
  if (/color$/i.test(property) || property === "background") return resolveColor(value, ctx);
  if (property === "opacity") return resolveNumber(value, ctx, ["opacity"]);
  if (property === "zIndex") return resolveNumber(value, ctx, ["z"]);
  if (property === "flexGrow" || property === "flexShrink") return resolveNumber(value, ctx, []);
  const ref = token(value);
  // Keywords (display, alignItems, position, …) pass through; lengths resolve
  if (!ref && /^[a-z][a-z- ]*$/.test(value) && value !== "auto" && value !== "none") return value;
  return resolveLength(value, ctx);
}

/** React Native takes "100" to "900" in steps of 100 (a 650 throws on iOS, falls back elsewhere). */
function rawWeight(value: string): string {
  if (!/^[1-9]00$/.test(value)) fail("fontWeight", value);
  return value;
}

type Declared = Record<string, NativeValue>;

/** Text first: em and currentColor on this element depend on its own font size and color. */
function resolveText(declared: Declared, input: ResolveInput): InheritedText {
  const ctx = { tokens: input.tokens, theme: input.theme, fontSize: input.inherited.fontSize, color: input.inherited.color };
  const text: InheritedText = { ...input.inherited };
  const str = (property: string) => {
    const value = declared[property];
    if (value !== undefined && typeof value !== "string") fail(property, value);
    return value as string | undefined;
  };
  const fontSize = str("fontSize");
  if (fontSize !== undefined) text.fontSize = absolute("fontSize", resolveLength(fontSize, ctx));
  const color = str("color");
  if (color !== undefined) text.color = resolveColor(color, ctx);
  const fontFamily = str("fontFamily");
  if (fontFamily !== undefined) {
    const ref = token(fontFamily);
    if (!ref || ref[0] !== "font") fail("fontFamily", fontFamily);
    text.fontFamily = lookup(input.tokens.font, ref[1], fontFamily);
  }
  const lineHeight = str("lineHeight");
  if (lineHeight !== undefined) text.lineHeight = resolveNumber(lineHeight, input, ["leading"]);
  const fontWeight = str("fontWeight");
  if (fontWeight !== undefined) {
    const ref = token(fontWeight);
    text.fontWeight = ref ? lookup(ref[0] === "weight" ? input.tokens.weight : undefined, ref[1], fontWeight) : rawWeight(fontWeight);
  }
  const letterSpacing = str("letterSpacing");
  if (letterSpacing !== undefined) {
    text.letterSpacing = absolute("letterSpacing", resolveLength(letterSpacing, { ...ctx, fontSize: text.fontSize }));
  }
  for (const key of ["fontStyle", "textAlign", "textTransform", "textDecorationLine"] as const) {
    const value = str(key);
    if (value !== undefined) (text as unknown as Record<string, string>)[key] = value;
  }
  return text;
}

/** The properties text inherits: what `ResolvedStyle.text` carries and `ownText` lists */
export const TEXT_PROPERTIES: ReadonlySet<string> = new Set([
  "color",
  "fontFamily",
  "fontSize",
  "fontWeight",
  "lineHeight",
  "letterSpacing",
  "fontStyle",
  "textAlign",
  "textTransform",
  "textDecorationLine",
]);

function variantsOf(recipe: NativeRecipe, given: ResolveInput["variants"]): Record<string, string> {
  let chosen: Record<string, string> = { ...recipe.defaultVariants };
  for (const [dimension, value] of Object.entries(given)) {
    if (value === undefined) continue;
    const declared = recipe.variants[dimension];
    if (!declared) fail(`variant dimension of ${recipe.name}`, dimension);
    if (value === false) {
      // As on the web, where variantData() writes no data- attribute for false
      const { [dimension]: _off, ...rest } = chosen;
      chosen = rest;
      continue;
    }
    const name = String(value);
    if (!declared.includes(name)) fail(`${recipe.name} ${dimension}`, name);
    chosen[dimension] = name;
  }
  return chosen;
}

function checkStates(states: ReadonlySet<string> | undefined) {
  for (const state of states ?? []) if (!NATIVE_STATES.has(state)) fail("state", state);
}

/**
 * Reduced motion as tokens.css does it on the web: every duration token is
 * 0ms, so motion written with tokens snaps (durations and delays alike),
 * while a literal duration keeps running. A recipe that must keep moving
 * under reduced motion, like a loading spinner, writes a literal.
 */
function motionTokens(input: ResolveInput): NativeTokens {
  if (!input.reducedMotion) return input.tokens;
  const duration = Object.fromEntries(Object.keys(input.tokens.duration).map((k) => [k, 0])) as NativeTokens["duration"];
  return { ...input.tokens, duration };
}

export function resolveRecipe(
  recipe: NativeRecipe,
  target: { slot: string; part?: string },
  input: ResolveInput,
): ResolvedStyle {
  const variants = variantsOf(recipe, input.variants);
  checkStates(input.root);
  checkStates(input.self);
  if (!Object.hasOwn(input.tokens.themes, input.theme)) fail("theme", input.theme);

  let declared: Declared = {};
  for (const rule of recipe.rules) {
    if (rule.target.slot !== target.slot || rule.target.part !== target.part) continue;
    const { when } = rule;
    if (when.variants && Object.entries(when.variants).some(([d, v]) => variants[d] !== v)) continue;
    if (when.root?.some((s) => !input.root.has(s))) continue;
    if (when.self?.some((s) => !input.self?.has(s))) continue;
    declared = { ...declared, ...rule.style };
  }

  const text = resolveText(declared, input);
  const ctx: Ctx = { tokens: motionTokens(input), theme: input.theme, fontSize: text.fontSize, color: text.color };
  let box: Record<string, unknown> = {};
  let transitions: ResolvedTransition[] = [];
  let animations: ResolvedAnimation[] = [];
  let placeholderColor: string | undefined;
  for (const [property, value] of Object.entries(declared)) {
    if (TEXT_PROPERTIES.has(property)) continue;
    if (property === "transition") transitions = resolveTransitions(value as TransitionSpec[] | string, ctx);
    else if (property === "animation") animations = resolveAnimations(value as AnimationSpec[] | string, ctx, recipe);
    else if (property === "placeholderColor") placeholderColor = resolveColor(value as string, ctx);
    else box = { ...box, [property === "background" ? "backgroundColor" : property]: resolveBox(property, value, ctx) };
  }
  const ownText = Object.keys(declared).filter((property) => TEXT_PROPERTIES.has(property));
  return { box, text, ownText, motion: { transitions, animations }, ...(placeholderColor ? { placeholderColor } : {}) };
}
