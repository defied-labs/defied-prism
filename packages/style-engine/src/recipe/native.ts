/**
 * The native compile step (ADR-0001 Contracts §6): a recipe lowered to plain
 * rules a resolver applies in order, last match wins. The order is the
 * vanilla CSS cascade's: each rule carries the specificity of the exact
 * selector the CSS target emits for it, and that selector's position in the
 * stylesheet, so web and native agree on which rule wins by construction.
 *
 * Values stay symbolic: token references, rem, em, currentColor and ratio
 * line heights are the resolver's job (§7), which knows the theme and the
 * inherited text.
 */
import { NATIVE_KEYFRAMES, type NativeFrame } from "@defied/prism-tokens";

import { flattenRecipe, flattenRecipeKeepingWeb, ROOT_SLOT, slotClassName, type Rule, type Segment } from "./compile";
import { classifyRecipe } from "./portability";
import { specificity, type Specificity } from "./specificity";
import type { OutlineSpec, StructuredValue } from "./structured";
import type { Recipe } from "./types";

/** Outline styles native can draw: "none" is web-only (RN draws it solid), so lowered output never has it. */
export type NativeOutlineSpec = Omit<OutlineSpec, "style"> & { style: Exclude<OutlineSpec["style"], "none"> };

export type NativeValue = string | Exclude<StructuredValue, OutlineSpec> | NativeOutlineSpec;

export interface NativeRule {
  target: { slot: string; part?: string };
  /** Every condition present must hold. States are named without "_": "checked", "focusVisible". */
  when: { variants?: Record<string, string>; root?: string[]; self?: string[] };
  /** Portable declarations only, camelCase; `placeholderColor` stands for `_placeholder: { color }`. */
  style: Record<string, NativeValue>;
}

export interface NativeRecipe {
  format: 1;
  name: string;
  /** dimension -> declared values, so an unknown value throws instead of matching nothing. */
  variants: Record<string, string[]>;
  defaultVariants: Record<string, string>;
  /** In vanilla-CSS cascade order: specificity, then stylesheet order. */
  rules: NativeRule[];
  /** Only the keyframes this recipe references. */
  keyframes: Record<string, readonly NativeFrame[]>;
}

const SIDES = ["Top", "Right", "Bottom", "Left"];
const each = (names: string[], value: NativeValue) => Object.fromEntries(names.map((n) => [n, value]));

/**
 * CSS initial values native must write out for a transitioned property no
 * rule sets unconditionally, so the transition starts where the web's does.
 * Text properties are inherited and always resolved, so they need none. A
 * transitioned property missing here fails lowering.
 */
export const TRANSITION_INITIAL: Record<string, NativeValue> = {
  transform: [],
  opacity: "1",
  backgroundColor: "transparent",
  outlineOffset: "0",
  ...each(["borderColor", ...SIDES.map((s) => `border${s}Color`)], "currentColor"),
  ...each(["borderWidth", ...SIDES.map((s) => `border${s}Width`), "borderInlineStartWidth", "borderInlineEndWidth"], "0"),
  ...each(["borderRadius", "borderTopLeftRadius", "borderTopRightRadius", "borderBottomLeftRadius", "borderBottomRightRadius"], "0"),
  ...each(["padding", "margin"].flatMap((p) => [p, ...[...SIDES, "Inline", "Block", "InlineStart", "InlineEnd", "BlockStart", "BlockEnd"].map((s) => `${p}${s}`)]), "0"),
  ...each(["gap", "rowGap", "columnGap", "minWidth", "minHeight"], "0"),
  ...each(["width", "height", "flexBasis", "top", "right", "bottom", "left", "inset", "insetInline", "insetInlineStart", "insetInlineEnd", "insetBlock"], "auto"),
  ...each(["maxWidth", "maxHeight"], "none"),
};

const INHERITED_TEXT = new Set(["color", "fontSize", "fontWeight", "lineHeight", "letterSpacing"]);

const FLEX = new Set(["flex", "inline-flex"]);

/** `background` (color only in portable scope) and `backgroundColor` are one property on native */
const nativeName = (property: string) => (property === "background" ? "backgroundColor" : property);

/**
 * A declaration as native receives it: CSS ignores the whitespace around a
 * value and reads "0400" or "400.0" as a weight; native compares strings, so
 * the value is normalized here, where the classifier already accepted it.
 */
function normalize(property: string, raw: unknown): NativeValue {
  const deep = (value: unknown): unknown => {
    if (typeof value === "string") return value.trim();
    if (Array.isArray(value)) return value.map(deep);
    if (value !== null && typeof value === "object") {
      return Object.fromEntries(Object.entries(value).map(([k, v]) => [k, deep(v)]));
    }
    return value;
  };
  const value = deep(raw);
  if (property === "fontWeight" && typeof value === "string" && /^[\d.]+$/.test(value)) return String(Number(value));
  if (property === "transition" && Array.isArray(value)) {
    return value.map((t: { property: string }) => ({ ...t, property: nativeName(t.property) })) as NativeValue;
  }
  return value as NativeValue;
}

interface Lowered {
  rule: NativeRule;
  /** A root -> slot rule: CSS puts it in @scope, which wins ties of specificity */
  scoped: boolean;
  specificity: Specificity;
  /** The selector's position in the stylesheet */
  order: number;
  /** First declaration's sequence, between rules sharing a selector */
  seq: number;
}

/** "_checked" -> "checked" */
const stateName = (segment: Segment) => segment.label.slice(1);

function conditions(rule: Rule): Pick<NativeRule, "target" | "when"> {
  const partAt = rule.chain.findIndex((s) => s.kind === "part");
  if (partAt !== -1 && rule.chain.slice(partAt + 1).some((s) => s.kind === "state" && s.label !== "_placeholder")) {
    throw new Error(
      `[prism] ${rule.slot} ${rule.chain.map((s) => s.label).join(" > ")}: a part's own state has no native source yet.`,
    );
  }
  const own = rule.chain.filter((s) => s.kind === "state" && s.label !== "_placeholder").map(stateName);
  const root = rule.scope.filter((s) => s.kind === "state").map(stateName);
  const isRoot = rule.slot === ROOT_SLOT;
  const variants =
    rule.origin === "base" ? undefined : Object.fromEntries([rule.origin.split(".") as [string, string]]);
  const rootStates = isRoot ? own : root;
  const selfStates = isRoot ? [] : own;
  const part = partAt === -1 ? undefined : rule.chain[partAt]!.label.slice("part:".length);
  return {
    target: part ? { slot: rule.slot, part } : { slot: rule.slot },
    when: {
      ...(variants ? { variants } : {}),
      ...(rootStates.length ? { root: rootStates } : {}),
      ...(selfStates.length ? { self: selfStates } : {}),
    },
  };
}

function selectorOf(recipe: Recipe, rule: Rule): string {
  const own = `.${slotClassName(recipe, rule.slot, "vanilla")}${rule.chain.map((s) => s.css).join("")}`;
  if (!rule.scope.length) return own;
  return `.${slotClassName(recipe, ROOT_SLOT, "vanilla")}${rule.scope.map((s) => s.css).join("")} ${own}`;
}

const targetKey = (target: NativeRule["target"]) => `${target.slot}${target.part ? `/${target.part}` : ""}`;

/** Initial values Yoga doesn't share with CSS, one zero-specificity rule per element that needs them. */
function initialRules(rules: NativeRule[]): NativeRule[] {
  const byTarget = new Map<string, { target: NativeRule["target"]; style: Record<string, NativeValue> }>();
  const add = (target: NativeRule["target"], property: string, value: NativeValue) => {
    const entry = byTarget.get(targetKey(target)) ?? { target, style: {} };
    entry.style = { ...entry.style, [property]: value };
    byTarget.set(targetKey(target), entry);
  };
  const setsUnconditionally = (target: NativeRule["target"], property: string) =>
    rules.some((r) => targetKey(r.target) === targetKey(target) && Object.keys(r.when).length === 0 && property in r.style);

  for (const rule of rules) {
    // Yoga lays out in a column by default; CSS flex containers run in a row.
    // Written whenever the element can be flex, unless a rule sets the
    // direction in every state (the runtime ignores it on block elements).
    if (FLEX.has(rule.style.display as string) && !setsUnconditionally(rule.target, "flexDirection")) {
      add(rule.target, "flexDirection", "row");
    }
    const transitions = Array.isArray(rule.style.transition) ? (rule.style.transition as { property: string }[]) : [];
    for (const { property } of transitions) {
      if (INHERITED_TEXT.has(property) || setsUnconditionally(rule.target, property)) continue;
      if (!Object.hasOwn(TRANSITION_INITIAL, property)) {
        throw new Error(`[prism] No native initial value for the transitioned property ${property} (${targetKey(rule.target)}).`);
      }
      add(rule.target, property, TRANSITION_INITIAL[property]!);
    }
  }
  return [...byTarget.values()].map(({ target, style }) => ({ target, when: {}, style }));
}

function referencedKeyframes(rules: NativeRule[]): NativeRecipe["keyframes"] {
  const names = rules.flatMap((r) =>
    Array.isArray(r.style.animation) ? (r.style.animation as { keyframes: string }[]).map((a) => a.keyframes) : [],
  );
  return Object.fromEntries(
    [...new Set(names)].sort().map((name) => {
      if (!Object.hasOwn(NATIVE_KEYFRAMES, name)) throw new Error(`[prism] Keyframes "${name}" have no native frames.`);
      return [name, NATIVE_KEYFRAMES[name as keyof typeof NATIVE_KEYFRAMES]];
    }),
  );
}

const compare = (a: Lowered, b: Lowered) => {
  for (let i = 0; i < 3; i++) if (a.specificity[i] !== b.specificity[i]) return a.specificity[i]! - b.specificity[i]!;
  // Scope proximity: at equal specificity a scoped declaration beats an unscoped one, whatever the order
  if (a.scoped !== b.scoped) return a.scoped ? 1 : -1;
  return a.order - b.order || a.seq - b.seq;
};

export function lowerRecipeNative(recipe: Recipe): NativeRecipe {
  const portability = classifyRecipe(recipe);
  if (portability.native === "blocked") {
    const list = portability.undecided.map((u) => `${u.slot} ${u.origin} ${u.path || "-"} ${u.property}: ${u.reason}`);
    throw new Error(`[prism] Recipe "${recipe.name}" can't be lowered to native; undecided:\n  ${list.join("\n  ")}`);
  }

  // Stylesheet position of each selector, exactly as the vanilla target emits them
  const position = new Map<string, number>();
  for (const rule of flattenRecipe(recipe).rules) {
    const selector = selectorOf(recipe, rule);
    if (!position.has(selector)) position.set(selector, position.size);
  }

  // Keyed by selector and conditions: a state and a variant can compile to
  // the same selector ([data-orientation="horizontal"]) yet stay distinct on native
  const lowered = new Map<string, Lowered>();
  let seq = 0;
  for (const rule of flattenRecipeKeepingWeb(recipe).rules) {
    if (rule.web) continue;
    const selector = selectorOf(recipe, rule);
    // A web override replaces a declaration in place, so every portable selector has a CSS block
    const order = position.get(selector);
    if (order === undefined) throw new Error(`[prism] Internal: no stylesheet position for ${selector} in "${recipe.name}".`);
    const isPlaceholder = rule.chain.some((s) => s.label === "_placeholder");
    const key = isPlaceholder ? "placeholderColor" : nativeName(rule.key);
    const where = conditions(rule);
    const id = `${selector}|${JSON.stringify(where)}`;
    const existing = lowered.get(id);
    const style = { ...(existing?.rule.style ?? {}), [key]: normalize(rule.key, rule.raw) };
    lowered.set(id, {
      rule: { ...where, style },
      scoped: rule.scope.length > 0,
      specificity: existing?.specificity ?? specificity(selector),
      order: existing?.order ?? order,
      seq: existing?.seq ?? seq++,
    });
  }

  const ordered = [...lowered.values()].sort(compare).map((l) => l.rule);
  return {
    format: 1,
    name: recipe.name,
    variants: Object.fromEntries(Object.entries(recipe.variants ?? {}).map(([d, values]) => [d, Object.keys(values)])),
    defaultVariants: recipe.defaultVariants ?? {},
    rules: [...initialRules(ordered), ...ordered],
    keyframes: referencedKeyframes(ordered),
  };
}
