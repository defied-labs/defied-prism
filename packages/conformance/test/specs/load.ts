import { readFileSync } from "node:fs";
import { join } from "node:path";
import type { Recipe } from "@defied/prism-style-engine";

const read = (path: string) => JSON.parse(readFileSync(join(import.meta.dirname, path), "utf8")) as Recipe;

/** A component's shipped recipe.json */
export const shipped = (name: string) => read(`../../../core/components/${name}/recipe.json`);
/** The recipe as it was before its format-2 migration */
export const format1 = (name: string) => read(`../../../style-engine/test/fixtures/${name}.format1.json`);
