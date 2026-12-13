/**
 * Form as Form.tsx renders it: a <form> with no variants (variantData({})
 * writes nothing) around a few fixed-size fields, so the column gap shows.
 */
import { BOX, type Combination, type ComponentSpec, data, variantCover } from "../component";
import { shipped } from "./load";

const recipe = shipped("form");

export const spec: ComponentSpec<Combination> = {
  name: "form",
  recipe,
  elements: { root: { selector: '[data-slot="form"]', slot: "root", inFlex: false } },
  combinations: (["light", "dark"] as const).flatMap((theme) =>
    variantCover(recipe, {}).map((variants) => ({ theme, variants })),
  ),
  markup: (classes, c) =>
    `<div class="${c.theme}"><form data-slot="form" ${data(c.variants)} class="${classes("root", c)}">` +
    `${BOX(120, 20)}${BOX(120, 20)}${BOX(80, 30)}</form></div>`,
  rootStates: () => [],
};
