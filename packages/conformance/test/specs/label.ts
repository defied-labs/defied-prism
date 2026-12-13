/**
 * Label as Label.tsx renders it: a <label> with its variants as data-*, the
 * text, and, when required, the asterisk (aria-hidden) as data-part. Both
 * with and without it, in every size and dimmed. No states: the disabled
 * look is the `dimmed` variant.
 */
import { BOX, type Combination, type ComponentSpec, data, variantCover } from "../component";
import { shipped } from "./load";

const recipe = shipped("label");

export interface LabelCombination extends Combination {
  /** The template's isRequired: renders the required indicator */
  required: boolean;
}

export const spec: ComponentSpec<LabelCombination> = {
  name: "label",
  recipe,
  elements: {
    root: { selector: '[data-slot="label"]', slot: "root", inFlex: false },
    required: {
      selector: '[data-slot="label"] [data-part="required-indicator"]',
      slot: "root",
      part: "required-indicator",
      parent: "root",
      inFlex: true,
      present: (c) => c.required,
    },
  },
  combinations: (["light", "dark"] as const).flatMap((theme) =>
    variantCover(recipe, { size: "md", dimmed: false }).flatMap((variants) =>
      [true, false].map((required) => ({ theme, variants, required })),
    ),
  ),
  markup: (classes, c) =>
    `<div class="${c.theme}"><label data-slot="label" ${data(c.variants)} class="${classes("root", c)}">` +
    `${BOX()}${c.required ? '<span data-part="required-indicator" aria-hidden="true">*</span>' : ""}</label></div>`,
  rootStates: () => [],
};
