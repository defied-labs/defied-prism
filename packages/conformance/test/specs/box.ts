/**
 * Box as Box.tsx renders it: one element (a <div> by default) with its
 * variants as data-*, around fixed-size content.
 */
import { BOX, type Combination, type ComponentSpec, data, variantCover } from "../component";
import { shipped } from "./load";

const recipe = shipped("box");

export const spec: ComponentSpec<Combination> = {
  name: "box",
  recipe,
  elements: { root: { selector: '[data-slot="box"]', slot: "root", inFlex: false } },
  combinations: (["light", "dark"] as const).flatMap((theme) =>
    variantCover(recipe, { padding: "none", background: "none" }).map((variants) => ({ theme, variants })),
  ),
  markup: (classes, c) => `<div class="${c.theme}"><div data-slot="box" ${data(c.variants)} class="${classes("root", c)}">${BOX()}</div></div>`,
  rootStates: () => [],
};
