/**
 * A component as the conformance suites see it (ADR-0001 phase 2). One
 * declarative spec drives both checks:
 * - web: the format-2 recipe renders like the format-1 recipe it replaced,
 *   every computed property of every element, in Chromium
 * - parity: the native resolver agrees with the browser's cascade winner for
 *   every portable property the recipe declares
 *
 * The spec mirrors the component's React template: the markup and data
 * attributes it writes, the class names it builds with slotClass, and the
 * states its React Native template feeds the resolver. Both checks run the
 * same combinations, so the parity check is also the web check's canary: a
 * combination whose state or variant never reached the page renders like
 * the resting state, which the resolver (told the state is on) disagrees with.
 */
import { compile } from "@tailwindcss/node";
import {
  type InheritedText,
  type NativeRecipe,
  type ResolvedStyle,
  resolveRecipe,
  slotClass,
  variantData,
} from "@defied/prism-core";
import {
  type CompileOptions,
  compileRecipeCss,
  compileRecipeTailwind,
  lowerRecipeNative,
  type Recipe,
} from "@defied/prism-style-engine";
import { buildTailwindCss, buildTokensNative } from "@defied/prism-tokens";
import { afterAll, beforeAll, describe, expect, it } from "vitest";

import { closeBrowser, type Measured, measure, openBrowser, type Snapshot } from "./harness";
import {
  type Container,
  comparedAs,
  autoMargins,
  declaredProperties,
  expectedCss,
  NOT_COMPARED,
  PARITY_PROPERTIES,
  sameValue,
  visible,
} from "./parity";

export type Variants = Record<string, string | boolean | undefined>;

export interface Combination {
  theme: "light" | "dark";
  /** As the template passes them to slotClass and variantData, defaults included */
  variants: Variants;
  pointer?: "hover" | "active";
  /** true: one Tab; a number: that many */
  focusVisible?: boolean | number;
  reducedMotion?: boolean;
}

export interface ElementSpec<C extends Combination> {
  selector: string;
  slot: string;
  part?: string;
  /** The element whose text this one inherits; omitted: the page's */
  parent?: string;
  /** Inside a flex container: CSS blockifies inline-flex and inline-block children */
  inFlex: boolean;
  /** Rendered in this combination (default: always) */
  present?: (c: C) => boolean;
  /** States of this instance, for repeated slots (the resolver's `self`) */
  self?: (c: C) => string[];
  /**
   * false: the element has no text of its own (an <hr>, a radio <input>),
   * so only the text properties it declares are compared. Its inherited
   * text can't show, and the UA styles form controls' text in ways native
   * has no counterpart for.
   */
  paintsText?: false;
}

export interface ComponentSpec<C extends Combination> {
  name: string;
  /** The recipe as shipped (format 2 for a migrated component) */
  recipe: Recipe;
  /** Parents before children; the first is the layout origin and the default pointer target */
  elements: Record<string, ElementSpec<C>>;
  combinations: readonly C[];
  /** The template's markup, inside the theme's class */
  markup: (classes: Classes<C>, c: C) => string;
  /** The root's states, as the React Native template derives them */
  rootStates: (c: C) => string[];
  /** The element the pointer goes to */
  pointerTarget?: string;
  /**
   * The width % lengths of a parentless element resolve against:
   * harness.ts's 400px viewport less 16px padding each side. Elements with a
   * parent resolve against the parent's box (containingBlock).
   */
  containerWidth?: number;
}

export type Classes<C> = (slot: string, c: C) => string;
export interface Styling<C> {
  css: string;
  classes: Classes<C>;
}

export const CONTAINER_WIDTH = 400 - 2 * 16;

/**
 * What the page gives the first element (harness.ts's body): 13px and weight
 * 300, which no token has, so a rule that sets text to the token the page
 * would otherwise give (md, regular) can't be lost unnoticed; black.
 */
export const PAGE_TEXT: InheritedText = {
  fontSize: 13,
  lineHeight: 1.2,
  color: "#000000ff",
  fontFamily: null,
  fontWeight: "300",
  letterSpacing: 0,
};

/** A fixed box instead of text, so layout doesn't depend on installed fonts */
export const BOX = (width = 40, height = 10) =>
  `<span style="display:inline-block;width:${width}px;height:${height}px"></span>`;

/** The data-* attributes a template spreads on every slot (variantData) */
export const data = (variants: Variants) =>
  Object.entries(variantData(variants))
    .map(([k, v]) => `${k}="${v}"`)
    .join(" ");

const OWN = new Set(["theme", "variants", "pointer", "focusVisible", "reducedMotion"]);

/** "light size=md tone=muted disabled hover focus-visible reduced-motion" */
export function label(c: Combination): string {
  const variants = Object.entries(c.variants)
    .filter(([, v]) => v !== undefined)
    .map(([k, v]) => `${k}=${v}`);
  const extra = Object.entries(c)
    .filter(([k, v]) => !OWN.has(k) && v !== false && v !== undefined)
    .map(([k, v]) => (v === true ? k : `${k}=${v}`));
  const focus = c.focusVisible ? [`focus-visible${typeof c.focusVisible === "number" ? `x${c.focusVisible}` : ""}`] : [];
  return [c.theme, ...variants, ...extra, ...(c.pointer ? [c.pointer] : []), ...focus, ...(c.reducedMotion ? ["reduced-motion"] : [])].join(" ");
}

/**
 * The variant combinations that exercise every declared value: each value of
 * each dimension with the others at their defaults, plus the full product of
 * any two dimensions that style the same property of the same element, so
 * their cascade order is checked too.
 */
export function variantCover(recipe: Recipe, defaults: Variants): Variants[] {
  const dimensions = Object.entries(recipe.variants ?? {});
  const touches = new Map(
    dimensions.map(([name, values]) => [
      name,
      new Set(
        Object.values(values as Record<string, Record<string, unknown>>).flatMap((block) =>
          [...declaredProperties({ base: block })].flatMap(([element, properties]) => [...properties].map((p) => `${element}.${p}`)),
        ),
      ),
    ]),
  );
  const valuesOf = (name: string) =>
    Object.keys((recipe.variants ?? {})[name] as object).map((v) => (v === "true" ? true : v === "false" ? false : v));
  const out = new Map<string, Variants>();
  const add = (v: Variants) => out.set(JSON.stringify(Object.entries(v).sort()), v);
  add(defaults);
  for (const [name] of dimensions) for (const value of valuesOf(name)) add({ ...defaults, [name]: value });
  for (const [i, [a]] of dimensions.entries()) {
    for (const [b] of dimensions.slice(i + 1)) {
      if (![...touches.get(a)!].some((t) => touches.get(b)!.has(t))) continue;
      for (const va of valuesOf(a)) for (const vb of valuesOf(b)) add({ ...defaults, [a]: va, [b]: vb });
    }
  }
  return [...out.values()];
}

export function vanilla<C extends Combination>(recipe: Recipe, options?: CompileOptions): Styling<C> {
  const { css, classNames } = compileRecipeCss(recipe, "vanilla", options);
  return { css, classes: (slot) => classNames[slot] ?? "" };
}

/** Real Tailwind v4 with its preflight and Prism's theme, building exactly the classes the template uses. */
export async function tailwind<C extends Combination>(
  spec: ComponentSpec<C>,
  recipe: Recipe,
  options?: CompileOptions,
): Promise<Styling<C>> {
  const { slots } = compileRecipeTailwind(recipe, options);
  const classes: Classes<C> = (slot, c) => slotClass(slots, slot, c.variants);
  const compiler = await compile(`@import "tailwindcss";\n${buildTailwindCss()}`, {
    base: import.meta.dirname,
    onDependency() {},
  });
  const slotNames = [...new Set(Object.values(spec.elements).map((e) => e.slot))];
  const all = spec.combinations.flatMap((c) => slotNames.map((s) => classes(s, c)));
  return { css: compiler.build([...new Set(all.join(" ").split(/\s+/).filter(Boolean))]), classes };
}

const TARGETS = ["vanilla", "tailwind"] as const;
export type Target = (typeof TARGETS)[number];

function build<C extends Combination>(
  target: Target,
  spec: ComponentSpec<C>,
  recipe: Recipe,
  options?: CompileOptions,
): Promise<Styling<C>> {
  return target === "vanilla" ? Promise.resolve(vanilla<C>(recipe, options)) : tailwind(spec, recipe, options);
}

/** The pre-migration recipe is frozen, ties a migration fixed included */
const FROZEN: CompileOptions = { checkStateTies: false };

function present<C extends Combination>(spec: ComponentSpec<C>, c: C): [string, ElementSpec<C>][] {
  return Object.entries(spec.elements).filter(([, e]) => e.present?.(c) ?? true);
}

/** `page`: inline style of a block wrapped around the markup, to change what it inherits */
function snapshot<C extends Combination>(spec: ComponentSpec<C>, styling: Styling<C>, c: C, page?: string): Snapshot {
  const html = spec.markup(styling.classes, c);
  return {
    html: page === undefined ? html : `<div style="${page}">${html}</div>`,
    focusVisible: c.focusVisible,
    reducedMotion: c.reducedMotion,
    pointer: c.pointer,
    pointerTarget: spec.pointerTarget ? spec.elements[spec.pointerTarget]!.selector : undefined,
  };
}

function render<C extends Combination>(
  spec: ComponentSpec<C>,
  styling: Styling<C>,
  c: C,
  properties: readonly string[] | "all",
  page?: string,
) {
  const selectors = Object.fromEntries(present(spec, c).map(([name, e]) => [name, e.selector]));
  return measure(styling.css, snapshot(spec, styling, c, page), selectors, properties);
}

const differences = (a: Record<string, string>, b: Record<string, string>) =>
  [...new Set([...Object.keys(a), ...Object.keys(b)])].filter((p) => a[p] !== b[p]);

/** Each present element's measured differences between two stylings, as "<label> <element>.<property>: a vs b" */
export async function compareWeb<C extends Combination>(
  spec: ComponentSpec<C>,
  now: Styling<C>,
  then: Styling<C>,
  c: C,
  expectChange?: ExpectChange<C>,
  thenPage?: string,
) {
  const [a, b] = [await render(spec, now, c, "all"), await render(spec, then, c, "all", thenPage)];
  const mismatches: string[] = [];
  let changed = 0;
  for (const element of Object.keys(a)) {
    expect(Object.keys(a[element]!).length, `${label(c)} ${element}: computed property count`).toBeGreaterThan(200);
    const old = expectChange ? expectChange(element, b[element]!, c) : b[element]!;
    // Counted only where it changes a value: an exception that no longer
    // differs from format 1 (fixed upstream, or never there) must fail the pin
    if (differences(old, b[element]!).length > 0) changed++;
    for (const p of differences(a[element]!, old)) mismatches.push(`${label(c)} ${element}.${p}: ${a[element]![p]} vs ${old[p]}`);
  }
  return { mismatches, changed };
}

/**
 * A documented, intended difference: format 1's computed values of an
 * element as format 2 must have them. Returns the same object when the
 * change doesn't apply, a new one when it does.
 */
export type ExpectChange<C> = (element: string, before: Record<string, string>, c: C) => Record<string, string>;

/** Top-level entries of a comma-separated list (commas inside cubic-bezier() stay) */
const entries = (list: string) => list.split(/,\s*(?![^()]*\))/);
const TRANSITION_LISTS = ["transition-property", "transition-duration", "transition-timing-function", "transition-delay", "transition-behavior"];

/**
 * Format 1's transition lists without one property's entry: for a
 * transition of a property the element never sets, which animated nothing.
 */
export function withoutTransition(values: Record<string, string>, property: string): Record<string, string> {
  const index = entries(values["transition-property"] ?? "").indexOf(property);
  if (index === -1) return values;
  const out = { ...values };
  for (const p of TRANSITION_LISTS) out[p] = entries(values[p]!).filter((_, i) => i !== index).join(", ");
  return out;
}

export interface WebOptions<C extends Combination> {
  /** The recipe before migration */
  before: Recipe;
  /**
   * Intended differences (documented in the test), and how many element
   * renders they change a value in: an exception that stops applying, or
   * that format 1 already had, fails.
   */
  expectChange?: {
    change: ExpectChange<C>;
    /** Pinned, not derived from `change`: a combination added or lost fails */
    count: number;
    /** The targets the change is in (default both); the others must match format 1 unchanged */
    targets?: readonly Target[];
  };
  /**
   * Format 1 rendered inside a block with this inline style, on these targets
   * (default both): for a value format 2 sets that format 1 inherited from the
   * page there, and everything that follows from it (an input's intrinsic
   * width follows its font). Format 2 still renders on the bare page, so
   * losing the value still shows. Must still be needed: without it, the first
   * combination has to differ.
   */
  beforePage?: { style: string; targets?: readonly Target[] };
  /** A changed recipe, and what the comparison must report for it: proves the comparison can fail */
  negative: { change: (recipe: Recipe) => Recipe; combination: C; expected: string[] };
}

/** Format 2 renders like format 1, in every combination, vanilla CSS and Tailwind. */
export function describeWebEquivalence<C extends Combination>(spec: ComponentSpec<C>, options: WebOptions<C>): void {
  beforeAll(openBrowser, 60_000);
  afterAll(closeBrowser, 60_000);
  describe.each(TARGETS)(`${spec.name}, %s: computed styles in Chromium`, (target) => {
    const documented = options.expectChange && (options.expectChange.targets ?? TARGETS).includes(target) ? options.expectChange : undefined;
    const page = options.beforePage && (options.beforePage.targets ?? TARGETS).includes(target) ? options.beforePage.style : undefined;

    it("match the pre-migration recipe in every combination", { timeout: 300_000 }, async () => {
      const [now, then] = [await build(target, spec, spec.recipe), await build(target, spec, options.before, FROZEN)];
      const mismatches: string[] = [];
      let changed = 0;
      for (const c of spec.combinations) {
        const result = await compareWeb(spec, now, then, c, documented?.change, page);
        mismatches.push(...result.mismatches);
        changed += result.changed;
      }
      expect(mismatches).toEqual([]);
      expect(changed, "renders the documented change applied to").toBe(documented?.count ?? 0);
      if (page !== undefined) {
        const bare = await compareWeb(spec, now, then, spec.combinations[0]!, documented?.change);
        expect(bare.mismatches.length, "beforePage no longer changes anything: remove it").toBeGreaterThan(0);
      }
    });

    it("the comparison catches a changed recipe (negative control)", { timeout: 60_000 }, async () => {
      const { change, combination, expected } = options.negative;
      expect(expected.length, "a negative control that expects no mismatch proves nothing").toBeGreaterThan(0);
      const [now, then] = [await build(target, spec, change(spec.recipe)), await build(target, spec, options.before, FROZEN)];
      const found = (await compareWeb(spec, now, then, combination, documented?.change, page)).mismatches.map((m) => m.slice(label(combination).length + 1).split(":")[0]);
      expect(found.sort()).toEqual([...expected].sort());
    });
  });
}

/** Every present element's resolved style, parents first, each inheriting its parent's text. */
export function resolveElements<C extends Combination>(spec: ComponentSpec<C>, native: NativeRecipe, c: C) {
  const tokens = buildTokensNative();
  const input = { variants: c.variants, root: new Set(spec.rootStates(c)), tokens, theme: c.theme, reducedMotion: Boolean(c.reducedMotion) };
  const out: Record<string, { style: ResolvedStyle; inFlex: boolean; element: ElementSpec<C> }> = {};
  for (const [name, element] of present(spec, c)) {
    const parent = element.parent ? out[element.parent] : undefined;
    if (element.parent && !parent) throw new Error(`${spec.name}: ${name}'s parent ${element.parent} isn't resolved before it`);
    const style = resolveRecipe(
      native,
      { slot: element.slot, ...(element.part ? { part: element.part } : {}) },
      { ...input, inherited: parent?.style.text ?? PAGE_TEXT, ...(element.self ? { self: new Set(element.self(c)) } : {}) },
    );
    out[name] = { style, inFlex: element.inFlex, element };
  }
  return out;
}

const SIDES = ["Top", "Right", "Bottom", "Left"] as const;

/** One side of a resolved padding or border, in dp, from the most specific property the resolver kept */
function edge(box: Record<string, unknown>, kind: "padding" | "border", side: (typeof SIDES)[number]): number {
  const axis = side === "Left" || side === "Right" ? "Inline" : "Block";
  const value =
    kind === "padding"
      ? (box[`padding${side}`] ?? box[`padding${axis}`] ?? box.padding ?? 0)
      : (box[`border${side}Width`] ?? box.borderWidth ?? 0);
  if (typeof value !== "number") throw new Error(`parity: ${kind} ${side} is ${JSON.stringify(value)}, not dp`);
  return value;
}

/**
 * The box a child's % lengths resolve against, as CSS defines it: the
 * parent's padding box for an absolutely positioned child (when the parent
 * is positioned, so it is the containing block), its content box otherwise.
 *
 * A side the parent declares no size for is sized by layout. `laidOut` is
 * the parent's measured border box: Yoga sizes the parent by the same
 * content, and that content's own sizes are compared, so the % resolves
 * against it. Without it, such a side is left out and a % against it throws.
 */
export function containingBlock(parent: ResolvedStyle, child: ResolvedStyle, laidOut: Container = {}): Container {
  const box = parent.box;
  const absolute = child.box.position === "absolute";
  // Not its containing block: a % length on the child then throws for want of one
  if (absolute && box.position !== "relative" && box.position !== "absolute") return {};
  const borderBox = box.boxSizing === "border-box";
  const size = (dimension: "width" | "height", a: (typeof SIDES)[number], b: (typeof SIDES)[number]) => {
    const declared = box[dimension];
    const outer = typeof declared === "number" ? declared : laidOut[dimension];
    if (outer === undefined) return undefined;
    const border = edge(box, "border", a) + edge(box, "border", b);
    const padding = edge(box, "padding", a) + edge(box, "padding", b);
    // A declared border-box size and a measured box include border and padding; a declared content-box size neither
    const content = borderBox || typeof declared !== "number" ? outer - border - padding : outer;
    return absolute ? content + padding : content;
  };
  const out: Container = {};
  const width = size("width", "Left", "Right");
  const height = size("height", "Top", "Bottom");
  if (width !== undefined) out.width = width;
  if (height !== undefined) out.height = height;
  return out;
}

/** An element's painted border box, as the harness measures it (`x y width height`) */
function measuredBox(values: Record<string, string> | undefined): Container {
  const [, , width, height] = (values?.box ?? "").split(" ").map(Number);
  return width === undefined || Number.isNaN(width) ? {} : { width, height: height! };
}

const OPPOSITE: Record<string, string> = { marginLeft: "marginRight", marginRight: "marginLeft", marginTop: "marginBottom", marginBottom: "marginTop" };

/**
 * Every combination's resolved values against the browser's: mismatches, the
 * element.property pairs compared (by slot or part), and how many values.
 * An auto margin's px is layout, not a declared value: it must equal the
 * opposite side's, which is what auto on both sides centers by, and the
 * recipe must ask for it there (with no free space, auto and 0 measure alike).
 */
export async function compareParity<C extends Combination>(spec: ComponentSpec<C>, native: NativeRecipe, styling: Styling<C>) {
  const declared = declaredProperties(spec.recipe);
  const autos = autoMargins(spec.recipe);
  const mismatches: string[] = [];
  const seen = new Set<string>();
  const rendered = new Set<string>();
  let compared = 0;
  for (const c of spec.combinations) {
    const computed: Measured = await render(spec, styling, c, PARITY_PROPERTIES);
    const resolved = resolveElements(spec, native, c);
    for (const [name, { style, inFlex, element }] of Object.entries(resolved)) {
      const key = element.part ?? element.slot;
      rendered.add(key);
      const parent = element.parent ? resolved[element.parent]!.style : undefined;
      const options = {
        inFlex,
        declared: declared.get(key) ?? new Set<string>(),
        container: parent
          ? containingBlock(parent, style, measuredBox(computed[element.parent!]))
          : { width: spec.containerWidth ?? CONTAINER_WIDTH },
        ...(element.paintsText === false ? { paintsText: false } : {}),
      };
      for (const [property, expected] of Object.entries(expectedCss(style, options))) {
        const raw = computed[name]![property];
        if (raw === undefined) throw new Error(`parity: ${property} isn't measured; add it to PARITY_PROPERTIES`);
        const actual = visible(property, raw);
        const ok =
          expected === "auto" && OPPOSITE[property]
            ? autos.has(`${key}.${property}`) && actual === computed[name]![OPPOSITE[property]!]
            : sameValue(expected, actual);
        compared++;
        seen.add(`${key}.${property}`);
        if (!ok) mismatches.push(`${label(c)} ${name}.${property}: native ${expected}, web ${actual}`);
      }
    }
  }
  return { mismatches, seen, rendered, compared };
}

export interface ParityOptions {
  /** Values compared over all combinations, measured once: a drop means something went unchecked */
  compared: number;
  /**
   * A native recipe that disagrees with the browser, and every mismatch it
   * must cause: "<element>.<property>" -> count. The counts must add up to
   * all the mismatches, so the break is exactly as wide as intended.
   */
  negative: { wrong: (native: NativeRecipe) => NativeRecipe; expected: Record<string, number> };
}

/** The native resolver agrees with the browser's cascade, vanilla CSS and Tailwind (ADR-0001 D8 V9). */
export function describeParity<C extends Combination>(spec: ComponentSpec<C>, options: ParityOptions): void {
  const native = lowerRecipeNative(spec.recipe);
  const declared = declaredProperties(spec.recipe);
  beforeAll(openBrowser, 60_000);
  afterAll(closeBrowser, 60_000);
  describe.each(TARGETS)(`${spec.name}, %s: native resolver vs the browser's cascade`, (target) => {
    it("agree on every portable property in every combination", { timeout: 600_000 }, async () => {
      const { mismatches, seen, rendered, compared } = await compareParity(spec, native, await build(target, spec, spec.recipe));
      expect(mismatches).toEqual([]);
      expect(compared).toBe(options.compared);
      // Every element the recipe styles was rendered and resolved in some
      // combination, and every property it declares was compared somewhere,
      // or is listed with a reason
      expect([...declared.keys()].filter((k) => !rendered.has(k))).toEqual([]);
      const unchecked = [...declared].flatMap(([element, properties]) =>
        [...properties]
          .filter((p) => !Object.hasOwn(NOT_COMPARED, p) && !comparedAs(p).some((css) => seen.has(`${element}.${css}`)))
          .map((p) => `${element}.${p}`),
      );
      expect(unchecked).toEqual([]);
    });

    it("reports a resolver that disagrees (negative control)", { timeout: 600_000 }, async () => {
      const { mismatches } = await compareParity(spec, options.negative.wrong(native), await build(target, spec, spec.recipe));
      const counts = Object.entries(options.negative.expected);
      expect(counts.reduce((n, [, count]) => n + count, 0), "a negative control that expects no mismatch proves nothing").toBeGreaterThan(0);
      for (const [needle, count] of counts) {
        expect(mismatches.filter((m) => m.includes(` ${needle}:`)), needle).toHaveLength(count);
      }
      // Nothing else broke: the listed mismatches are all of them
      expect(mismatches, "mismatches beyond the listed ones").toHaveLength(counts.reduce((n, [, count]) => n + count, 0));
    });
  });
}
