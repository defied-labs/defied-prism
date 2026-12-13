import { describe, expect, it } from "vitest";

import {
  classifyRecipe,
  compileRecipeCss,
  compileRecipeTailwind,
  flattenRecipe,
  lowerRecipeNative,
  type Recipe,
} from "../src/recipe";

/**
 * A recipe from a newer format must be refused, not compiled without the
 * parts this version doesn't know: a CLI that dropped compound variants would
 * install a badge with no colors on every target, and say nothing.
 */
const recipe = (r: Record<string, unknown>) => ({ name: "probe", format: 2, base: { color: "#ff0000" }, ...r }) as unknown as Recipe;

const entryPoints = (r: Recipe) => [
  ["flattenRecipe", () => flattenRecipe(r)],
  ["vanilla CSS", () => compileRecipeCss(r, "vanilla")],
  ["CSS Modules", () => compileRecipeCss(r, "modules")],
  ["Tailwind", () => compileRecipeTailwind(r)],
  ["native lowering", () => lowerRecipeNative(r)],
  ["portability classifier", () => classifyRecipe(r)],
] as const;

const compound = recipe({
  variants: { status: { info: {} }, variant: { solid: {} } },
  compoundVariants: [{ when: { status: "info", variant: "solid" }, styles: { background: "#0000ff" } }],
});

describe("keys this version doesn't understand", () => {
  it.each(entryPoints(compound))("%s refuses a top-level key it doesn't know (compoundVariants)", (_name, run) => {
    expect(run).toThrow(/Recipe "probe" has "compoundVariants", which this version doesn't understand/);
  });

  it("names every unknown top-level key at once", () => {
    expect(() => flattenRecipe(recipe({ compoundVariants: [], tokens: {} }))).toThrow(/has "compoundVariants", "tokens"/);
  });

  it.each([
    ["a prefixed construct", { "when:dark": { color: "#000000" } }],
    ["a selector", { "&:hover": { color: "#000000" } }],
    ["a kebab-case property", { "background-color": "#000000" }],
  ])("refuses a block key that isn't a property, state, part or slot: %s", (_name, extra) => {
    for (const [, run] of entryPoints(recipe({ base: { color: "#ff0000", ...extra } }))) {
      expect(run).toThrow(/isn't a property, state, part or slot this version understands/);
    }
  });

  it("refuses unknown keys inside web, state, part and variant blocks too", () => {
    for (const base of [
      { web: { "when:x": "1" } },
      { _hover: { "when:x": "1" } },
      { "part:icon": { "when:x": "1" } },
    ]) {
      expect(() => flattenRecipe(recipe({ base }))).toThrow(/"when:x" in .* isn't a property/);
    }
    expect(() => flattenRecipe(recipe({ variants: { size: { sm: { "when:x": "1" } } } }))).toThrow(/"when:x" in size\.sm/);
  });

  it("refuses a defaultVariants that isn't an object", () => {
    expect(() => flattenRecipe(recipe({ defaultVariants: "sm" }))).toThrow(/defaultVariants in recipe "probe" must be an object/);
  });

  it("still accepts camelCase, vendor-prefixed and custom properties", () => {
    const ok = recipe({ base: { color: "#ff0000", WebkitTapHighlightColor: "transparent", "--prism-x": "1px" } });
    expect(() => compileRecipeCss(ok, "vanilla")).not.toThrow();
    expect(compileRecipeCss(ok, "vanilla").css).toMatch(/-webkit-tap-highlight-color: transparent;[\s\S]*--prism-x: 1px;/);
  });
});
