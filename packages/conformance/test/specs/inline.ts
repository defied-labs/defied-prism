/**
 * Inline as Inline.tsx renders it: one element (a <div> by default) with
 * gap, align, justify and wrap as data-*, around items of different heights
 * so alignment, justification and gaps all change the layout.
 */
import { BOX, type Combination, type ComponentSpec, data, variantCover } from "../component";
import { shipped } from "./load";

const recipe = shipped("inline");

export const spec: ComponentSpec<Combination> = {
  name: "inline",
  recipe,
  elements: { root: { selector: '[data-slot="inline"]', slot: "root", inFlex: false } },
  combinations: (["light", "dark"] as const).flatMap((theme) =>
    variantCover(recipe, { gap: "sm", align: "center", justify: "start", wrap: "wrap" }).map((variants) => ({ theme, variants })),
  ),
  markup: (classes, c) =>
    `<div class="${c.theme}"><div data-slot="inline" ${data(c.variants)} class="${classes("root", c)}">` +
    `${BOX(40, 10)}${BOX(60, 24)}${BOX(30, 16)}</div></div>`,
  rootStates: () => [],
};
