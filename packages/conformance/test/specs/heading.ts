/**
 * Heading as Heading.tsx renders it: an <h1>-<h6> (its `level`) with its
 * size as data-size, so every size overrides each level's own UA margin, font
 * size and weight. Every level is rendered at every size: the UA defaults
 * differ per level, and the size is independent of it. Text is a fixed-size
 * box. No states.
 */
import { BOX, type Combination, type ComponentSpec, data, variantCover } from "../component";
import { shipped } from "./load";

const recipe = shipped("heading");

export interface HeadingCombination extends Combination {
  level: 1 | 2 | 3 | 4 | 5 | 6;
}

/** The template's DEFAULT_HEADING_SIZE: the size a level gets when `size` is omitted */
const DEFAULT_SIZE = { 1: "xl", 2: "lg", 3: "md", 4: "sm", 5: "xs", 6: "xs" } as const;
const LEVELS = [1, 2, 3, 4, 5, 6] as const;

export const spec: ComponentSpec<HeadingCombination> = {
  name: "heading",
  recipe,
  elements: { root: { selector: '[data-slot="heading"]', slot: "root", inFlex: false } },
  combinations: (["light", "dark"] as const).flatMap((theme) =>
    LEVELS.flatMap((level) => variantCover(recipe, { size: DEFAULT_SIZE[level] }).map((variants) => ({ theme, level, variants }))),
  ),
  markup: (classes, c) =>
    `<div class="${c.theme}"><h${c.level} data-slot="heading" ${data(c.variants)} class="${classes("root", c)}">${BOX(120)}</h${c.level}></div>`,
  rootStates: () => [],
};
