import { transform } from "lightningcss";
import { compile } from "@tailwindcss/node";
import { type NativeRecipe, resolveRecipe } from "@defied/prism-core";
import { compileRecipeCss, compileRecipeTailwind, lowerRecipeNative, type Recipe } from "@defied/prism-style-engine";
import { buildTailwindCss, buildTokensNative } from "@defied/prism-tokens";
import { afterAll, beforeAll, describe, expect, it } from "vitest";

import { closeBrowser, measure, openBrowser } from "./harness";

/**
 * ADR-0001 D3.2 root -> slot rules in a real browser: what vanilla CSS
 * (@scope), Tailwind (:not(:where())) and the native resolver (each
 * instance's own root) give the same slot, for nested instances and for a
 * specificity tie. Native is the reference: a slot follows its own root only.
 */
const tokens = buildTokensNative();

type Styling = { css: string; root: string; slot: (slot: string, variants?: Record<string, string>) => string };

function vanilla(recipe: Recipe): Styling {
  const { css, classNames } = compileRecipeCss(recipe, "vanilla");
  return { css, root: classNames.root!, slot: (slot) => classNames[slot]! };
}

async function tailwind(recipe: Recipe): Promise<Styling> {
  const { slots } = compileRecipeTailwind(recipe);
  const classes = (slot: string, variants: Record<string, string> = {}) =>
    [slots[slot]!.base, ...Object.entries(variants).map(([d, v]) => slots[slot]!.variants[d]?.[v] ?? "")].join(" ").trim();
  const compiler = await compile(`@import "tailwindcss";\n${buildTailwindCss()}`, { base: import.meta.dirname, onDependency() {} });
  const all = Object.keys(slots).flatMap((slot) => [classes(slot), ...Object.keys(recipe.variants ?? {}).flatMap((d) => Object.keys(recipe.variants![d]!).map((v) => classes(slot, { [d]: v })))]);
  return { css: compiler.build(all.join(" ").split(/\s+/).filter(Boolean)), root: classes("root"), slot: classes };
}

beforeAll(openBrowser, 60_000);
afterAll(closeBrowser, 60_000);

describe("nested instances", () => {
  const recipe = {
    name: "probe",
    format: 2,
    base: { display: "block", _open: { "slot:content": { opacity: "0.5" } } },
    slots: { content: { display: "block", opacity: "1" } },
  } as Recipe;
  const native: NativeRecipe = lowerRecipeNative(recipe);

  /** Instances nested outer to inner, each `true` when open; every content's opacity */
  async function opacities(styling: Styling, levels: boolean[]): Promise<string[]> {
    let html = "";
    for (let i = levels.length - 1; i >= 0; i--) {
      const state = levels[i] ? "open" : "closed";
      html = `<div class="${styling.root}" data-state="${state}"><div class="${styling.slot("content")}" data-id="c${i}">${html}</div></div>`;
    }
    const selectors = Object.fromEntries(levels.map((_, i) => [`c${i}`, `[data-id="c${i}"]`]));
    const measured = await measure(styling.css, { html }, selectors, ["opacity"]);
    return levels.map((_, i) => measured[`c${i}`]!.opacity!);
  }

  const expected = (levels: boolean[]) =>
    levels.map((open) => {
      const resolved = resolveRecipe(native, { slot: "content" }, {
        variants: {},
        root: new Set(open ? ["open"] : []),
        tokens,
        theme: "light",
        inherited: { fontSize: 16, lineHeight: 1.2, color: "#000000ff", fontFamily: null, fontWeight: "400", letterSpacing: 0 },
        reducedMotion: false,
      });
      return String(resolved.box.opacity);
    });

  const twoLevels = [
    [true, false],
    [false, true],
    [true, true],
    [false, false],
  ];

  it.each(twoLevels)("vanilla: open %s > open %s, each slot follows its own root", async (...levels) => {
    expect(await opacities(vanilla(recipe), levels)).toEqual(expected(levels));
  });

  it.each(twoLevels)("tailwind: open %s > open %s, each slot follows its own root", async (...levels) => {
    expect(await opacities(await tailwind(recipe), levels)).toEqual(expected(levels));
  });

  it("vanilla: three alternating levels follow their own roots too", async () => {
    const levels = [true, false, true];
    expect(await opacities(vanilla(recipe), levels)).toEqual(expected(levels));
  });

  it("tailwind: three alternating levels are the known exception (open > closed > open)", async () => {
    // :not(:where(open closed slot)) also leaves out the innermost open instance's slot
    expect(await opacities(await tailwind(recipe), [true, false, true])).toEqual(["0.5", "1", "1"]);
    expect(expected([true, false, true])).toEqual(["0.5", "1", "0.5"]);
  });

  it("without @scope the outer instance would leak into the inner one (the bug this fixes)", async () => {
    const leaky = vanilla(recipe);
    // The same rule as a plain descendant selector, as root -> slot rules compiled before @scope
    const css = leaky.css.replace(/@scope \([^)]+\) to \([^)]+\) \{\n {2}:where\(:scope\)([^{]+)\{([^}]+)\}\n\}/g, "$1{$2}");
    expect(css).not.toContain("@scope");
    expect(await opacities({ ...leaky, css }, [true, false])).toEqual(["0.5", "0.5"]);
  });
});

describe("a root -> slot rule tying a slot's own rule", () => {
  // `.prism-probe[data-state="open"] .track` (in @scope) and
  // `.prism-probe-track[data-a="b"][data-state="open"]` are both (0,3,0)
  const recipe = {
    name: "probe",
    format: 2,
    base: { display: "block", _open: { "slot:track": { opacity: "0.2" } } },
    slots: { track: { display: "block" } },
    variants: { a: { b: { "slot:track": { _open: { opacity: "0.3" } } } } },
  } as Recipe;
  const native: NativeRecipe = lowerRecipeNative(recipe);

  const render = async (styling: Styling) => {
    const html =
      `<div class="${styling.root}" data-state="open" data-a="b">` +
      `<div class="${styling.slot("track", { a: "b" })}" data-state="open" data-a="b" data-id="t"></div></div>`;
    return (await measure(styling.css, { html }, { t: '[data-id="t"]' }, ["opacity"])).t!.opacity;
  };

  const nativeOpacity = () =>
    String(
      resolveRecipe(native, { slot: "track" }, {
        variants: { a: "b" },
        root: new Set(["open"]),
        self: new Set(["open"]),
        tokens,
        theme: "light",
        inherited: { fontSize: 16, lineHeight: 1.2, color: "#000000ff", fontFamily: null, fontWeight: "400", letterSpacing: 0 },
        reducedMotion: false,
      }).box.opacity,
    );

  it("vanilla: the scoped rule wins the tie (scope proximity), and native agrees", async () => {
    expect(await render(vanilla(recipe))).toBe("0.2");
    expect(nativeOpacity()).toBe("0.2");
  });

  it("tailwind agrees with vanilla", async () => {
    expect(await render(await tailwind(recipe))).toBe("0.2");
  });

  it("keeps its specificity after a production build lowers the CSS (lightningcss, Vite's default targets)", async () => {
    // (0,4,0) slot rule vs the (0,3,0) scoped one: lowering `&` to `:scope` would make it (0,4,0) and win
    const heavier = { ...recipe, variants: { a: { b: { "slot:track": { _open: { _selected: { opacity: "0.3" } } } } } } } as Recipe;
    const styling = vanilla(heavier);
    const targets = { chrome: 111 << 16, firefox: 114 << 16, safari: (16 << 16) | (4 << 8) };
    const lowered = transform({ filename: "probe.css", code: Buffer.from(styling.css), minify: true, targets }).code.toString();
    expect(lowered).toContain("@scope");
    const html =
      `<div class="${styling.root}" data-state="open" data-a="b">` +
      `<div class="${styling.slot("track")}" data-state="open" data-a="b" aria-selected="true" data-id="t"></div></div>`;
    const opacity = async (css: string) => (await measure(css, { html }, { t: '[data-id="t"]' }, ["opacity"])).t!.opacity;
    expect(await opacity(styling.css)).toBe("0.3");
    expect(await opacity(lowered)).toBe("0.3");
  });

  it("the scoped rule keeps the root's specificity: it beats a later (0,2,0) slot rule", async () => {
    // `&` alone weighs nothing in @scope; without the repeated condition this would be 0.3
    const lighter = { ...recipe, variants: { a: { b: { "slot:track": { opacity: "0.3" } } } } } as Recipe;
    expect(await render(vanilla(lighter))).toBe("0.2");
    expect(await render(await tailwind(lighter))).toBe("0.2");
  });
});
