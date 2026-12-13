/**
 * Container as Container.tsx renders it: one element (a <div> by default)
 * with its size as data-size, around fixed-size content.
 *
 * It sits in a 1400px parent, wider than every max width (40rem to 80rem),
 * so each size's auto margins center a narrower column and come out above
 * 0px: a native margin that isn't auto (0, or none) shows. full is none, so
 * width: 100% wins there and its margins are 0px.
 */
import { BOX, type Combination, type ComponentSpec, data, variantCover } from "../component";
import { shipped } from "./load";

const PARENT = 1400;

const recipe = shipped("container");

export const spec: ComponentSpec<Combination> = {
  name: "container",
  recipe,
  elements: { root: { selector: '[data-slot="container"]', slot: "root", inFlex: false } },
  containerWidth: PARENT,
  combinations: (["light", "dark"] as const).flatMap((theme) =>
    variantCover(recipe, { size: "lg" }).map((variants) => ({ theme, variants })),
  ),
  markup: (classes, c) =>
    `<div class="${c.theme}" style="width:${PARENT}px"><div data-slot="container" ${data(c.variants)} class="${classes("root", c)}">${BOX()}</div></div>`,
  rootStates: () => [],
};
