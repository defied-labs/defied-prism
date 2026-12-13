/**
 * Textarea as Textarea.tsx renders it: one <textarea> (no data-state) with
 * its variants as data-*, resize included, and the disabled and aria-invalid
 * attributes Field (or the caller) passes, and aria-disabled passed through
 * from the caller. A placeholder, so ::placeholder has something to color.
 * Its states are Input's, focus by mouse included: Chromium matches
 * :focus-visible on a pressed textarea too, so an RN TextInput must feed
 * "focusVisible" on every focus (see specs/input.ts).
 */
import { type ComponentSpec, data, variantCover } from "../component";
import { type FieldCombination, fieldAttributes, fieldStates, STATES } from "./input";
import { shipped } from "./load";

const recipe = shipped("textarea");

const DEFAULTS = { variant: "outlined", size: "md", resize: "vertical", fullWidth: false };

export const spec: ComponentSpec<FieldCombination> = {
  name: "textarea",
  recipe,
  elements: { root: { selector: '[data-slot="textarea"]', slot: "root", inFlex: false } },
  combinations: [
    ...(["light", "dark"] as const).flatMap((theme) =>
      variantCover(recipe, DEFAULTS).flatMap((variants) => STATES.map((s) => ({ theme, variants, ...s }))),
    ),
    // Reduced motion: the border transition snaps
    ...[STATES[0]!, STATES[1]!].map((s) => ({ theme: "light" as const, variants: DEFAULTS, reducedMotion: true, ...s })),
  ],
  markup: (classes, c) => {
    const attributes = [
      'placeholder="Notes"',
      ...fieldAttributes(c),
      'data-slot="textarea"',
      data(c.variants),
      `class="${classes("root", c)}"`,
    ];
    return `<div class="${c.theme}"><textarea ${attributes.join(" ")}></textarea></div>`;
  },
  rootStates: fieldStates,
};
