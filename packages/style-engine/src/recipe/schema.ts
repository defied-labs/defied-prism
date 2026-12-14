import { z } from "zod";

import { MAX_RECIPE_FORMAT } from "./compile";
import type { AnimationSpec, OutlineSpec, ShadowLayer, StructuredValue, TransformOp, TransitionSpec } from "./structured";
import type { Declarations } from "./types";

/**
 * The recipe contract as a zod schema, the source of the published JSON
 * Schema (`@defied/prism-core/recipe.schema.json`). Kept out of the package
 * index so the readers that bundle the style engine don't pull in zod.
 *
 * Each schema is annotated with its TypeScript type, and test/schema.test.ts
 * checks the inferred Recipe both ways and the top-level keys against
 * RECIPE_KEYS, so the schema can't drift from the types the readers compile.
 */

const Bezier = z.tuple([z.number(), z.number(), z.number(), z.number()]);
const Easing = z.union([z.string(), Bezier]);

const Transition: z.ZodType<TransitionSpec> = z.strictObject({
  property: z.string(),
  duration: z.string(),
  easing: Easing.optional(),
  delay: z.string().optional(),
});

const Animation: z.ZodType<AnimationSpec> = z.strictObject({
  keyframes: z.string(),
  duration: z.string(),
  easing: Easing.optional(),
  delay: z.string().optional(),
  iterations: z.union([z.number(), z.literal("infinite")]).optional(),
  direction: z.enum(["normal", "reverse", "alternate", "alternate-reverse"]).optional(),
  fill: z.enum(["none", "forwards", "backwards", "both"]).optional(),
});

const Shadow: z.ZodType<ShadowLayer> = z.strictObject({
  x: z.string(),
  y: z.string(),
  blur: z.string(),
  spread: z.string().optional(),
  color: z.string(),
});

const Outline: z.ZodType<OutlineSpec> = z.strictObject({
  width: z.string(),
  style: z.enum(["solid", "dashed", "dotted", "none"]),
  color: z.string(),
});

const Transform: z.ZodType<TransformOp> = z.union([
  z.strictObject({ translateX: z.string() }),
  z.strictObject({ translateY: z.string() }),
  z.strictObject({ scale: z.number() }),
  z.strictObject({ scaleX: z.number() }),
  z.strictObject({ scaleY: z.number() }),
  z.strictObject({ rotate: z.string() }),
]);

const Structured: z.ZodType<StructuredValue> = z.union([
  z.array(Transition),
  z.array(Animation),
  z.array(Shadow),
  Outline,
  z.array(Transform),
]);

/** A block: CSS values, nested state/part/slot/web blocks, or structured values. */
export const DeclarationsSchema: z.ZodType<Declarations> = z
  .lazy(() => z.record(z.string(), z.union([z.string(), Structured, DeclarationsSchema])))
  .meta({ id: "Declarations" });

export const RecipeSchema = z.strictObject({
  name: z.string().regex(/^[a-z][a-z0-9-]*$/),
  /** Every format up to MAX_RECIPE_FORMAT (a test keeps the two equal). */
  format: z.literal([1, 2]).optional(),
  base: DeclarationsSchema,
  slots: z.record(z.string(), DeclarationsSchema).optional(),
  variants: z.record(z.string(), z.record(z.string(), DeclarationsSchema)).optional(),
  defaultVariants: z.record(z.string(), z.string()).optional(),
});

/** Where the schema is published; its `$id`. */
export const RECIPE_SCHEMA_ID = "https://unpkg.com/@defied/prism-core/recipe.schema.json";

/** The JSON Schema (draft 2020-12) of the recipe formats this reader understands. */
export function recipeJsonSchema(): Record<string, unknown> {
  const schema = z.toJSONSchema(RecipeSchema, {
    target: "draft-2020-12",
    io: "input",
    // zod emits a tuple as prefixItems alone, which allows any length; close it
    override: ({ zodSchema, jsonSchema }) => {
      const def = zodSchema._zod.def;
      if (def.type === "tuple" && !def.rest) {
        Object.assign(jsonSchema, { minItems: def.items.length, maxItems: def.items.length, items: false });
      }
    },
  });
  return {
    $schema: schema.$schema,
    $id: RECIPE_SCHEMA_ID,
    title: "Prism recipe",
    description: `A Prism component recipe, formats 1 to ${MAX_RECIPE_FORMAT}. Generated from @defied/prism-style-engine; do not edit.`,
    ...Object.fromEntries(Object.entries(schema).filter(([key]) => key !== "$schema")),
  };
}
