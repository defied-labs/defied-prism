import { describe, expect, it } from "vitest";

import { compileRecipeCss, compileRecipeTailwind, defineRecipe, type Recipe } from "../src/recipe";

/** ADR-0001 D5: web targets merge `web` into its enclosing block; web wins. */
const asWeb = defineRecipe({
  name: "chip",
  format: 2,
  base: {
    display: "inline-flex",
    web: { cursor: "pointer" },
    _disabled: { opacity: "{opacity.disabled}", web: { cursor: "not-allowed" } },
    "part:icon": { flexShrink: "0", web: { userSelect: "none" } },
  },
  slots: { label: { color: "{color.fg}", web: { whiteSpace: "nowrap" } } },
  variants: {
    size: { sm: { fontSize: "{text.sm}", web: { letterSpacing: "0.01em" } } },
  },
} as Recipe);

const asFormat1 = defineRecipe({
  name: "chip",
  base: {
    display: "inline-flex",
    cursor: "pointer",
    _disabled: { opacity: "{opacity.disabled}", cursor: "not-allowed" },
    "part:icon": { flexShrink: "0", userSelect: "none" },
  },
  slots: { label: { color: "{color.fg}", whiteSpace: "nowrap" } },
  variants: { size: { sm: { fontSize: "{text.sm}", letterSpacing: "0.01em" } } },
});

describe("web blocks", () => {
  it("compile to the same vanilla CSS and CSS Modules as the format-1 equivalent", () => {
    expect(compileRecipeCss(asWeb, "vanilla").css).toBe(compileRecipeCss(asFormat1, "vanilla").css);
    expect(compileRecipeCss(asWeb, "modules").css).toBe(compileRecipeCss(asFormat1, "modules").css);
  });

  it("compile to the same Tailwind classes as the format-1 equivalent (order aside)", () => {
    // Class order in the attribute doesn't affect Tailwind (the generated
    // stylesheet decides), and web rules are appended at the end of their block
    const sets = (recipe: Recipe) => {
      const { slots, tokens } = compileRecipeTailwind(recipe);
      const sort = (classes: string) => classes.split(" ").sort().join(" ");
      return {
        tokens,
        slots: Object.fromEntries(
          Object.entries(slots).map(([slot, { base, variants }]) => [
            slot,
            {
              base: sort(base),
              variants: Object.fromEntries(
                Object.entries(variants).map(([dim, values]) => [
                  dim,
                  Object.fromEntries(Object.entries(values).map(([v, c]) => [v, sort(c)])),
                ]),
              ),
            },
          ]),
        ),
      };
    };
    expect(sets(asWeb)).toEqual(sets(asFormat1));
  });

  it("override a portable value of the same property on web, whatever the key order", () => {
    const before = defineRecipe({
      name: "probe",
      format: 2,
      base: { web: { display: "grid" }, display: "flex" },
    } as Recipe);
    const after = defineRecipe({
      name: "probe",
      format: 2,
      base: { display: "flex", web: { display: "grid" } },
    } as Recipe);
    for (const recipe of [before, after]) {
      const { css } = compileRecipeCss(recipe, "vanilla");
      expect(css).toContain("display: grid;");
      expect(css).not.toContain("display: flex;");
    }
  });

  it("cannot be nested", () => {
    const nested = { name: "probe", base: { web: { web: { cursor: "pointer" } } } } as Recipe;
    expect(() => compileRecipeCss(nested)).toThrow(/"web" blocks can't be nested/);
  });

  it.each(["native", "ios", "android", "windows", "macos"])(
    "reserve the %s key until an ADR defines it",
    (key) => {
      const recipe = { name: "probe", base: { [key]: { cursor: "pointer" } } } as Recipe;
      expect(() => compileRecipeCss(recipe)).toThrow(/reserved/);
    },
  );

  it("must be objects", () => {
    const recipe = { name: "probe", base: { web: "cursor: pointer" } } as unknown as Recipe;
    expect(() => compileRecipeCss(recipe)).toThrow(/"web" .* must be an object/);
  });
});
