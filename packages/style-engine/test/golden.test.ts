import { existsSync, readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

import { compileRecipeCss, compileRecipeTailwind, type Recipe } from "../src/recipe";

/**
 * Golden snapshots of every shipped recipe in all three web targets
 * (ADR-0001 D6, phase 0). Portable-format work (web blocks, structured
 * values) must leave these byte-identical; a component that adopts a
 * construct whose CSS genuinely differs updates its own snapshot in the
 * same PR, and nothing else may move.
 */
const COMPONENTS = join(import.meta.dirname, "../../core/components");

const recipes: [string, Recipe][] = readdirSync(COMPONENTS, { withFileTypes: true })
  .filter((entry) => entry.isDirectory())
  .map((entry) => entry.name)
  .sort()
  .map((name) => [
    name,
    JSON.parse(readFileSync(join(COMPONENTS, name, "recipe.json"), "utf8")) as Recipe,
  ]);

const GOLDEN = join(import.meta.dirname, "__golden__");
const TARGETS = ["vanilla.css", "module.css", "tailwind.json", "meta.json"];

// Read before any snapshot runs: toMatchFileSnapshot silently recreates a
// deleted golden outside CI, so a deletion is only visible here.
const goldenAtStart = existsSync(GOLDEN) ? readdirSync(GOLDEN).sort() : [];

describe("golden web output", () => {
  it("has exactly one golden per component and target, none missing or orphaned", () => {
    const expected = recipes.flatMap(([name]) => TARGETS.map((t) => `${name}.${t}`)).sort();
    // A new component fails once here: its goldens are written by this run, rerun to pass.
    expect(goldenAtStart).toEqual(expected);
  });

  describe.each(recipes)("%s", (name, recipe) => {
    it("vanilla css", async () => {
      await expect(compileRecipeCss(recipe, "vanilla").css).toMatchFileSnapshot(
        `__golden__/${name}.vanilla.css`,
      );
    });

    it("css modules", async () => {
      await expect(compileRecipeCss(recipe, "modules").css).toMatchFileSnapshot(
        `__golden__/${name}.module.css`,
      );
    });

    it("tailwind", async () => {
      const { slots } = compileRecipeTailwind(recipe);
      await expect(`${JSON.stringify(slots, null, 2)}\n`).toMatchFileSnapshot(
        `__golden__/${name}.tailwind.json`,
      );
    });

    it("tokens and class names", async () => {
      const { tokens, classNames } = compileRecipeCss(recipe, "vanilla");
      await expect(`${JSON.stringify({ tokens, classNames }, null, 2)}
`).toMatchFileSnapshot(
        `__golden__/${name}.meta.json`,
      );
    });
  });
});
