import { describe, expect, it } from "vitest";

import {
  assertRecipeFormat,
  classifyRecipe,
  compileRecipeCss,
  compileRecipeTailwind,
  flattenRecipe,
  lowerRecipeNative,
  MAX_RECIPE_FORMAT,
  type Recipe,
} from "../src/recipe";

/**
 * A recipe's `format` is the lowest reader version that can compile it. A
 * reader refuses a newer one with "update" before any other check, so the
 * user learns what to do instead of reading about a construct it introduced.
 */
const recipe = (r: Record<string, unknown>) => ({ name: "probe", base: { color: "#ff0000" }, ...r }) as unknown as Recipe;

const entryPoints = (r: Recipe) => [
  ["flattenRecipe", () => flattenRecipe(r)],
  ["vanilla CSS", () => compileRecipeCss(r, "vanilla")],
  ["CSS Modules", () => compileRecipeCss(r, "modules")],
  ["Tailwind", () => compileRecipeTailwind(r)],
  ["native lowering", () => lowerRecipeNative(r)],
  ["portability classifier", () => classifyRecipe(r)],
] as const;

const UPDATE = /^\[prism\] Recipe "probe" is format 3, but this version reads recipe formats 1 to 2\. Update @defied\/prism-cli to install it\.$/;

describe("recipe format version", () => {
  it("reads formats 1 to 2", () => {
    expect(MAX_RECIPE_FORMAT).toBe(2);
  });

  it.each(entryPoints(recipe({ format: 3 })))("%s refuses a newer format with the update message", (_name, run) => {
    expect(run).toThrow(UPDATE);
  });

  it("says update, not unknown key, for a newer recipe with constructs this reader doesn't know", () => {
    const compound = recipe({
      format: 3,
      variants: { status: { info: {} }, variant: { solid: {} } },
      compoundVariants: [{ when: { status: "info", variant: "solid" }, styles: { background: "#0000ff" } }],
    });
    expect(() => flattenRecipe(compound)).toThrow(UPDATE);
    expect(() => flattenRecipe(compound)).not.toThrow(/doesn't understand/);
  });

  it("says update even when the newer recipe's blocks are ones this reader would reject", () => {
    expect(() => flattenRecipe(recipe({ format: 4, base: { "when:dark": { color: "#000000" } } }))).toThrow(
      /is format 4, but this version reads recipe formats 1 to 2/,
    );
  });

  it.each([
    ["zero", 0],
    ["a fraction", 1.5],
    ["a negative number", -2],
    ["a string", "2"],
    ["null", null],
    ["NaN", Number.NaN],
    ["Infinity", Number.POSITIVE_INFINITY],
    ["an object", { min: 2 }],
  ])("refuses a malformed format: %s", (_name, format) => {
    expect(() => flattenRecipe(recipe({ format }))).toThrow(/^\[prism\] Recipe "probe" has a malformed format .*: expected a whole number from 1 up, or none \(format 1\)\.$/);
  });

  it.each([
    ["absent", {}],
    ["1", { format: 1 }],
    ["2", { format: 2 }],
  ])("accepts format %s", (_name, extra) => {
    for (const [, run] of entryPoints(recipe(extra))) expect(run).not.toThrow();
  });

  it("checks the format on its own, for readers that validate before compiling", () => {
    expect(() => assertRecipeFormat(recipe({ format: 3 }))).toThrow(UPDATE);
    expect(() => assertRecipeFormat(recipe({ format: 2 }))).not.toThrow();
    expect(() => assertRecipeFormat(recipe({}))).not.toThrow();
  });
});
