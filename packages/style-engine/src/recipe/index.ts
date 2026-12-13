import type { TokenPath, TokenRef } from "@defied/prism-tokens";

import type { Recipe } from "./types";

export * from "./types";
export * from "./compile";
export * from "./portability";
export * from "./portable-properties";
export * from "./structured";
export * from "./native";
export { specificity, type Specificity } from "./specificity";
export { findStateTies, type StateTie, tailwindLater, tailwindVariants, variantKind } from "./state-ties";

/** Identity helper that gives recipe files type checking. */
export function defineRecipe<const R extends Recipe>(recipe: R): R {
  return recipe;
}

/** Typed token reference for use inside recipe values: token("color.primary"). */
export function token(path: TokenPath): TokenRef {
  return `{${path}}`;
}
