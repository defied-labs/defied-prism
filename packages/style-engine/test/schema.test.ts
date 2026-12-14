import { describe, expect, expectTypeOf, it } from "vitest";
import type { z } from "zod";

import { MAX_RECIPE_FORMAT, RECIPE_KEYS, type Recipe } from "../src/recipe";
import { RecipeSchema, recipeJsonSchema } from "../src/recipe/schema";

/** The schema is published as the recipe contract, so it must not drift from what the readers compile. */
describe("recipe schema", () => {
  it("has the same top-level keys as the reader", () => {
    expect(new Set(Object.keys(RecipeSchema.shape))).toEqual(RECIPE_KEYS);
  });

  it("infers exactly the Recipe type", () => {
    expectTypeOf<z.infer<typeof RecipeSchema>>().toEqualTypeOf<Recipe>();
  });

  it("allows every format this reader reads, and no other", () => {
    const formats = (recipeJsonSchema().properties as Record<string, { enum?: number[] }>).format?.enum;
    expect(formats).toEqual(Array.from({ length: MAX_RECIPE_FORMAT }, (_, i) => i + 1));
  });

  it("is closed at the top level and requires name and base", () => {
    const schema = recipeJsonSchema();
    expect(schema.additionalProperties).toBe(false);
    expect(schema.required).toEqual(["name", "base"]);
  });

  it("accepts a format-2 recipe and refuses a newer format, an unknown key and a missing base", () => {
    const ok = {
      name: "probe",
      format: 2,
      base: { color: "#ff0000", _hover: { color: "#000000" }, outline: { width: "1px", style: "solid", color: "red" } },
      variants: { size: { sm: { padding: "1px" } } },
      defaultVariants: { size: "sm" },
    };
    expect(RecipeSchema.safeParse(ok).success).toBe(true);
    expect(RecipeSchema.safeParse({ ...ok, format: 3 }).success).toBe(false);
    expect(RecipeSchema.safeParse({ ...ok, compoundVariants: [] }).success).toBe(false);
    expect(RecipeSchema.safeParse({ name: "probe" }).success).toBe(false);
  });
});
