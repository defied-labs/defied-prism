import { type InheritedText, type NativeRecipe, resolveRecipe } from "@defied/prism-core";
import { lowerRecipeNative } from "@defied/prism-style-engine";
import { buildTokensNative } from "@defied/prism-tokens";
import { afterAll, beforeAll, describe, expect, it } from "vitest";

import {
  type Combination,
  CONTAINER_WIDTH,
  combinations,
  label,
  type Part,
  recipe,
  SELECTORS,
  type Styling,
  snapshot,
  tailwind,
  vanilla,
} from "./button-fixture";
import { closeBrowser, measure, openBrowser } from "./harness";
import { comparedAs, declaredProperties, expectedCss, NOT_COMPARED, PARITY_PROPERTIES, sameValue, visible } from "./parity";

/**
 * ADR-0001 D8 gate 2, V9: for every portable property of the button, its
 * icon (1em of the button's font size) and its spinner (per-side
 * currentColor borders, the spin keyframes), the native resolver agrees with
 * the browser's cascade winner across variants, sizes, full width, themes,
 * interaction states and reduced motion, for vanilla CSS and Tailwind.
 *
 * The native states mirror what the RN template feeds the resolver: hover and
 * press only while the button is neither disabled nor loading (the web gates
 * them with :enabled:not([aria-disabled="true"])), focus with focus-visible.
 */
const native: NativeRecipe = lowerRecipeNative(recipe);
const declared = declaredProperties(recipe);
const tokens = buildTokensNative();

/** What the page gives the root: the browser default, 16px and black. */
const PAGE_TEXT: InheritedText = {
  fontSize: 16,
  lineHeight: 1.2,
  color: "#000000ff",
  fontFamily: null,
  fontWeight: "400",
  letterSpacing: 0,
};

/** The root states the RN Button derives from its props and interaction */
function nativeStates(c: Combination): Set<string> {
  const inert = c.disabled || c.loading;
  return new Set([
    ...(c.disabled ? ["disabled"] : []),
    // Loading styles follow data-state="loading", which disabled overrides
    ...(c.loading && !c.disabled ? ["loading"] : []),
    ...(!inert && c.pointer ? ["hover"] : []),
    ...(!inert && c.pointer === "active" ? ["active"] : []),
    ...(c.focusVisible ? ["focus", "focusVisible"] : []),
  ]);
}

function resolveAll(n: NativeRecipe, c: Combination) {
  const variants = { variant: c.variant, size: c.size, fullWidth: c.fullWidth };
  const input = { variants, root: nativeStates(c), tokens, theme: c.theme, reducedMotion: c.reducedMotion };
  const root = resolveRecipe(n, { slot: "root" }, { ...input, inherited: PAGE_TEXT });
  const part = (name: string) => resolveRecipe(n, { slot: "root", part: name }, { ...input, inherited: root.text });
  return {
    root: { style: root, inFlex: false },
    icon: { style: part("icon"), inFlex: true },
    ...(c.loading ? { spinner: { style: part("spinner"), inFlex: true } } : {}),
  };
}

const selectors = (c: Combination) =>
  Object.fromEntries(Object.entries(SELECTORS).filter(([part]) => part !== "spinner" || c.loading)) as Record<Part, string>;

/** Every combination's resolved values against the browser's: mismatches, and what was compared */
async function compare(n: NativeRecipe, styling: Styling) {
  const mismatches: string[] = [];
  const seen = new Set<string>();
  let compared = 0;
  for (const c of combinations) {
    const computed = await measure(styling.css, snapshot(styling, c), selectors(c), PARITY_PROPERTIES);
    for (const [element, { style, inFlex }] of Object.entries(resolveAll(n, c))) {
      const options = { inFlex, declared: declared.get(element) ?? new Set<string>(), containerWidth: CONTAINER_WIDTH };
      for (const [property, expected] of Object.entries(expectedCss(style, options))) {
        const raw = computed[element]![property];
        if (raw === undefined) throw new Error(`parity: ${property} isn't measured; add it to PARITY_PROPERTIES`);
        const actual = visible(property, raw);
        compared++;
        seen.add(`${element}.${property}`);
        if (!sameValue(expected, actual)) mismatches.push(`${label(c)} ${element}.${property}: native ${expected}, web ${actual}`);
      }
    }
  }
  return { mismatches, seen, compared };
}

/** Measured once: 178 combinations x (root, icon, spinner while loading) properties */
const COMPARED = 11480;

beforeAll(openBrowser, 60_000);
afterAll(closeBrowser, 60_000);

describe.each([
  ["vanilla", vanilla],
  ["tailwind", tailwind],
] as const)("button, %s: native resolver vs the browser's cascade", (_target, build) => {
  it("agree on every portable property in every combination", { timeout: 300_000 }, async () => {
    const { mismatches, seen, compared } = await compare(native, await build(recipe));
    expect(mismatches).toEqual([]);
    expect(combinations).toHaveLength(178);
    // Pinned: a drop means a property or combination went unchecked; a rise is a visible diff
    expect(compared).toBe(COMPARED);
    // Every property the recipe declares was compared somewhere, or is listed with a reason
    const unchecked = [...declared].flatMap(([element, properties]) =>
      [...properties]
        .filter((p) => !Object.hasOwn(NOT_COMPARED, p) && !comparedAs(p).some((css) => seen.has(`${element}.${css}`)))
        .map((p) => `${element}.${p}`),
    );
    expect(unchecked).toEqual([]);
    expect([...declared.keys()].sort()).toEqual(["icon", "root", "spinner"]);
  });

  it("reports a resolver that disagrees (negative control)", { timeout: 300_000 }, async () => {
    // A native recipe whose spinner closes its gap and spins the other way
    const wrong: NativeRecipe = {
      ...native,
      rules: native.rules.map((r) =>
        r.target.part === "spinner" && r.style.borderRightColor
          ? { ...r, style: { ...r.style, borderRightColor: "currentColor" } }
          : r,
      ),
      keyframes: { ...native.keyframes, spin: [{ offset: 1, transform: [{ rotate: "-360deg" }] }] },
    };
    const { mismatches } = await compare(wrong, await build(recipe));
    const loading = combinations.filter((c) => c.loading).length;
    expect(mismatches.filter((m) => m.includes("spinner.borderRightColor"))).toHaveLength(loading);
    expect(mismatches.filter((m) => m.includes("spinner.animationKeyframes"))).toHaveLength(loading);
  });
});
