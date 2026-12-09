import { type InheritedText, type NativeRecipe, resolveRecipe } from "@defied/prism-core";
import { lowerRecipeNative } from "@defied/prism-style-engine";
import { buildTokensNative } from "@defied/prism-tokens";
import { afterAll, beforeAll, describe, expect, it } from "vitest";

import { closeBrowser, measure, openBrowser } from "./harness";
import { comparedAs, declaredProperties, expectedCss, NOT_COMPARED, PARITY_PROPERTIES, sameValue, visible } from "./parity";
import { type Combination, combinations, label, recipe, SELECTORS, type Styling, snapshot, tailwind, vanilla } from "./switch-fixture";

/**
 * ADR-0001 D8 gate 1, V9: for every portable property, the native resolver
 * agrees with the browser's cascade winner, across sizes, themes and state
 * combinations, for vanilla CSS and for Tailwind. Zero mismatches allowed.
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

function resolveAll(n: NativeRecipe, c: Combination) {
  const states = new Set([
    ...(c.checked ? ["checked"] : []),
    ...(c.disabled ? ["disabled"] : []),
    ...(c.focusVisible ? ["focus", "focusVisible"] : []),
  ]);
  const input = { variants: { size: c.size }, root: states, tokens, theme: c.theme, reducedMotion: c.reducedMotion };
  const root = resolveRecipe(n, { slot: "root" }, { ...input, inherited: PAGE_TEXT });
  const track = resolveRecipe(n, { slot: "track" }, { ...input, inherited: root.text });
  const thumb = resolveRecipe(n, { slot: "thumb" }, { ...input, inherited: track.text });
  return { root: { style: root, inFlex: false }, track: { style: track, inFlex: true }, thumb: { style: thumb, inFlex: true } };
}

/** Every combination's resolved values against the browser's: mismatches, and what was compared */
async function compare(n: NativeRecipe, styling: Styling) {
  const mismatches: string[] = [];
  const seen = new Set<string>();
  let compared = 0;
  for (const c of combinations) {
    const computed = await measure(styling.css, snapshot(styling, c), SELECTORS, PARITY_PROPERTIES);
    for (const [slot, { style, inFlex }] of Object.entries(resolveAll(n, c))) {
      for (const [property, expected] of Object.entries(expectedCss(style, { inFlex, declared: declared.get(slot) ?? new Set() }))) {
        const raw = computed[slot]![property];
        if (raw === undefined) throw new Error(`parity: ${property} isn't measured; add it to PARITY_PROPERTIES`);
        const actual = visible(property, raw);
        compared++;
        seen.add(`${slot}.${property}`);
        if (!sameValue(expected, actual)) mismatches.push(`${label(c)} ${slot}.${property}: native ${expected}, web ${actual}`);
      }
    }
  }
  return { mismatches, seen, compared };
}

/** Measured once: 48 combinations x (root, track, thumb) properties */
const COMPARED = 3488;

beforeAll(openBrowser, 60_000);
afterAll(closeBrowser, 60_000);

describe.each([
  ["vanilla", vanilla],
  ["tailwind", tailwind],
] as const)("switch, %s: native resolver vs the browser's cascade", (_target, build) => {
  it("agree on every portable property in every combination", async () => {
    const { mismatches, seen, compared } = await compare(native, await build(recipe));
    expect(mismatches).toEqual([]);
    expect(combinations).toHaveLength(48);
    // Pinned: a drop means a property or combination went unchecked; a rise is a visible diff
    expect(compared).toBe(COMPARED);
    // Every property the recipe declares was compared somewhere, or is listed with a reason
    const unchecked = [...declared].flatMap(([slot, properties]) =>
      [...properties].filter((p) => !Object.hasOwn(NOT_COMPARED, p) && !comparedAs(p).some((css) => seen.has(`${slot}.${css}`))).map((p) => `${slot}.${p}`),
    );
    expect(unchecked).toEqual([]);
  });

  it("reports a resolver that disagrees (negative control)", async () => {
    // A native recipe whose checked thumb travels 1px too far ("0.875rem" -> "15px")
    const farther = (op: { translateX: string }) => ({ translateX: `${Number.parseFloat(op.translateX) * 16 + 1}px` });
    const wrong: NativeRecipe = {
      ...native,
      rules: native.rules.map((r) => {
        const ops = r.style.transform;
        if (r.target.slot !== "thumb" || !Array.isArray(ops) || ops.length === 0) return r;
        return { ...r, style: { ...r.style, transform: [farther(ops[0] as { translateX: string })] } };
      }),
    };
    const { mismatches } = await compare(wrong, await build(recipe));
    const checked = combinations.filter((c) => c.checked).length;
    expect(mismatches.filter((m) => m.includes("thumb.transform"))).toHaveLength(checked);
  });
});
