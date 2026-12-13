/**
 * Text as Text.tsx renders it: a <p>, <span> or <div> (its `as`) with size,
 * tone, weight and truncate as data-*, around a fixed-size box. No states.
 *
 * Every element `as` allows is rendered, since their UA defaults differ (the
 * <p>'s 1em margins, the <span>'s inline display). Besides variantCover,
 * every size is combined with every tone and every weight: a tone's unitless
 * line height computes against the size's font size, and the weight is
 * checked at each size too.
 */
import { BOX, type Combination, type ComponentSpec, data, type Variants, variantCover } from "../component";
import { shipped } from "./load";

const recipe = shipped("text");

export interface TextCombination extends Combination {
  as: "p" | "span" | "div";
}

const DEFAULTS: Variants = { size: "md", tone: "body", weight: "regular", truncate: false };
const valuesOf = (dimension: string) => Object.keys(recipe.variants![dimension]!);
/** Every value of `a` with every value of `b`, the other dimensions at their defaults */
const product = (a: string, b: string): Variants[] =>
  valuesOf(a).flatMap((va) => valuesOf(b).map((vb) => ({ ...DEFAULTS, [a]: va, [b]: vb })));

const unique = (list: Variants[]) => [...new Map(list.map((v) => [JSON.stringify(Object.entries(v).sort()), v])).values()];
const VARIANTS = unique([...variantCover(recipe, DEFAULTS), ...product("size", "tone"), ...product("size", "weight")]);

export const spec: ComponentSpec<TextCombination> = {
  name: "text",
  recipe,
  elements: { root: { selector: '[data-slot="text"]', slot: "root", inFlex: false } },
  combinations: (["light", "dark"] as const).flatMap((theme) =>
    (["p", "span", "div"] as const).flatMap((as) => VARIANTS.map((variants) => ({ theme, as, variants }))),
  ),
  markup: (classes, c) =>
    `<div class="${c.theme}"><${c.as} data-slot="text" ${data(c.variants)} class="${classes("root", c)}">${BOX(120)}</${c.as}></div>`,
  rootStates: () => [],
};
