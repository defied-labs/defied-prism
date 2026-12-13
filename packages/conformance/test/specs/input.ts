/**
 * Input as Input.tsx renders it: one <input> with data-state from its
 * machine (empty, focusedEmpty or disabled here: no value is typed), its
 * variants as data-*, and the disabled and aria-invalid attributes Field (or
 * the caller) passes, plus aria-disabled, which the template passes through
 * from the caller's props. A placeholder, so ::placeholder has something to
 * color.
 *
 * Focus: Chromium matches :focus-visible on a text input however it got
 * focus, a click included (it takes keyboard input), so the focus ring shows
 * on every focus. A React Native template must therefore feed "focusVisible"
 * with "focus" on EVERY focus of its TextInput, not only on keyboard focus;
 * the pressed combinations below focus by mouse and prove the web does.
 */
import { type Combination, type ComponentSpec, data, variantCover } from "../component";
import { shipped } from "./load";

const recipe = shipped("input");

export interface FieldCombination extends Combination {
  disabled: boolean;
  invalid: boolean;
  /** aria-disabled="true" from the caller: still focusable, but hover is gated off */
  ariaDisabled?: boolean;
}

type State = Pick<FieldCombination, "disabled" | "invalid" | "ariaDisabled" | "pointer" | "focusVisible">;

/**
 * Each state alone, the ones that style the border together (hover and
 * focus over invalid, all three at once: the cascade decides which border
 * wins), the hover the web gates off on a disabled or aria-disabled control,
 * and focus by mouse: "active" presses the field, which focuses it (no
 * :active style: the recipe has none). A press on a disabled field focuses
 * nothing; one on an aria-disabled field still focuses it.
 */
export const STATES: State[] = [
  { disabled: false, invalid: false },
  { disabled: false, invalid: false, pointer: "hover" },
  { disabled: false, invalid: false, focusVisible: true },
  { disabled: false, invalid: false, focusVisible: true, pointer: "hover" },
  { disabled: false, invalid: false, pointer: "active" },
  { disabled: false, invalid: true },
  { disabled: false, invalid: true, pointer: "hover" },
  { disabled: false, invalid: true, focusVisible: true },
  { disabled: false, invalid: true, focusVisible: true, pointer: "hover" },
  { disabled: false, invalid: true, pointer: "active" },
  { disabled: false, invalid: false, ariaDisabled: true, pointer: "hover" },
  { disabled: false, invalid: false, ariaDisabled: true, pointer: "active" },
  { disabled: true, invalid: false },
  { disabled: true, invalid: false, pointer: "hover" },
  { disabled: true, invalid: false, pointer: "active" },
  { disabled: true, invalid: true },
];

/** Focused: by Tab, or by a press on a field that can take focus (not disabled) */
export const focused = (c: FieldCombination) => Boolean(c.focusVisible) || (c.pointer === "active" && !c.disabled);

/**
 * The states the RN template feeds the resolver: hover only on an enabled,
 * not aria-disabled control (:hover:enabled:not([aria-disabled="true"])),
 * and focusVisible with every focus, a press's included (see above).
 */
export const fieldStates = (c: FieldCombination) => [
  ...(c.disabled ? ["disabled"] : []),
  ...(c.invalid ? ["invalid"] : []),
  ...(!c.disabled && !c.ariaDisabled && c.pointer ? ["hover"] : []),
  ...(focused(c) ? ["focus", "focusVisible"] : []),
];

/** The field's attributes for its states, as the template (with Field) writes them */
export const fieldAttributes = (c: FieldCombination) => [
  ...(c.invalid ? ['aria-invalid="true"'] : []),
  ...(c.ariaDisabled ? ['aria-disabled="true"'] : []),
  ...(c.disabled ? ["disabled"] : []),
];

const DEFAULTS = { variant: "outlined", size: "md", fullWidth: false };

export const spec: ComponentSpec<FieldCombination> = {
  name: "input",
  recipe,
  elements: { root: { selector: '[data-slot="input"]', slot: "root", inFlex: false } },
  combinations: [
    ...(["light", "dark"] as const).flatMap((theme) =>
      variantCover(recipe, DEFAULTS).flatMap((variants) => STATES.map((s) => ({ theme, variants, ...s }))),
    ),
    // Reduced motion: the border transition snaps
    ...[STATES[0]!, STATES[1]!].map((s) => ({ theme: "light" as const, variants: DEFAULTS, reducedMotion: true, ...s })),
  ],
  markup: (classes, c) => {
    // The markup is static, so a press's focus is written up front
    const state = c.disabled ? "disabled" : focused(c) ? "focusedEmpty" : "empty";
    const attributes = [
      'placeholder="Name"',
      ...fieldAttributes(c),
      `data-state="${state}"`,
      'data-slot="input"',
      data(c.variants),
      `class="${classes("root", c)}"`,
    ];
    return `<div class="${c.theme}"><input ${attributes.join(" ")}></div>`;
  },
  rootStates: fieldStates,
};
