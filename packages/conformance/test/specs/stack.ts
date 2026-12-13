/**
 * Stack as Stack.tsx renders it: one element (a <div> by default) with gap,
 * align and justify as data-*, around items of different widths so
 * alignment changes the layout, and a fixed height so justify does too.
 */
import { BOX, type Combination, type ComponentSpec, data, variantCover } from "../component";
import { shipped } from "./load";

const recipe = shipped("stack");

export const spec: ComponentSpec<Combination> = {
  name: "stack",
  recipe,
  elements: { root: { selector: '[data-slot="stack"]', slot: "root", inFlex: false } },
  combinations: (["light", "dark"] as const).flatMap((theme) =>
    variantCover(recipe, { gap: "md", align: "stretch", justify: "start" }).map((variants) => ({ theme, variants })),
  ),
  markup: (classes, c) =>
    `<div class="${c.theme}"><div data-slot="stack" ${data(c.variants)} class="${classes("root", c)}" style="height:160px">` +
    `${BOX(40, 10)}${BOX(120, 10)}${BOX(80, 10)}</div></div>`,
  rootStates: () => [],
};
