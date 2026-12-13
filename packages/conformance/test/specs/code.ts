/**
 * Code as Code.tsx renders it: one inline <code> with no variants and no
 * data-* but its data-slot, around fixed-size content. Its text comes from
 * the page (fontSize 0.85em and paddings in em resolve against it).
 */
import { BOX, type Combination, type ComponentSpec } from "../component";
import { shipped } from "./load";

const recipe = shipped("code");

export const spec: ComponentSpec<Combination> = {
  name: "code",
  recipe,
  elements: { root: { selector: '[data-slot="code"]', slot: "root", inFlex: false } },
  combinations: (["light", "dark"] as const).map((theme) => ({ theme, variants: {} })),
  markup: (classes, c) => `<div class="${c.theme}"><code data-slot="code" class="${classes("root", c)}">${BOX()}</code></div>`,
  rootStates: () => [],
};
