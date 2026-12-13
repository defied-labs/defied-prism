/**
 * RadioGroup as RadioGroup.tsx renders it with two Radios: a role=radiogroup
 * <div>, then per radio a <label> item holding the control <span> (the
 * native <input type="radio"> and, only while checked, the indicator part)
 * and the label text. Every slot carries orientation and size as data-*.
 * The first radio is measured; the second stays unchecked.
 *
 * The radio's states are its own: checked, hover (gated off by :enabled
 * while disabled), keyboard focus (the first radio is the group's tab stop),
 * disabled and invalid (both set on the group, written on every radio).
 * The pointer goes to the radio; the indicator above it has
 * pointer-events: none.
 */
import { BOX, type Combination, type ComponentSpec, data, variantCover } from "../component";
import { shipped } from "./load";

const recipe = shipped("radio-group");

export interface RadioGroupCombination extends Combination {
  checked: boolean;
  disabled: boolean;
  invalid: boolean;
}

type C = RadioGroupCombination;
type State = Omit<C, "theme" | "variants">;

const REST = { checked: false, disabled: false, invalid: false };

const STATES: State[] = [
  REST,
  { ...REST, checked: true },
  { ...REST, pointer: "hover" },
  { ...REST, checked: true, pointer: "hover" },
  { ...REST, focusVisible: true },
  { ...REST, checked: true, focusVisible: true },
  { ...REST, disabled: true },
  { ...REST, disabled: true, checked: true },
  // Gated: a disabled radio keeps its resting border
  { ...REST, disabled: true, pointer: "hover" },
  { ...REST, invalid: true },
  { ...REST, invalid: true, checked: true },
  { ...REST, invalid: true, pointer: "hover" },
  // Disabled keeps the danger border (it sets none of its own)
  { ...REST, invalid: true, disabled: true },
  { ...REST, invalid: true, focusVisible: true },
  // Hover outranks both: its selector is the most specific
  { ...REST, invalid: true, checked: true, pointer: "hover" },
  // Hover is gated off a disabled radio, so checked + invalid decides the border
  { ...REST, invalid: true, checked: true, disabled: true, pointer: "hover" },
  { ...REST, pointer: "hover", focusVisible: true },
  // Token durations snap: the transitions and the indicator's fade-in
  { ...REST, checked: true, reducedMotion: true },
  { ...REST, pointer: "hover", reducedMotion: true },
];

export const spec: ComponentSpec<C> = {
  name: "radio-group",
  recipe,
  elements: {
    root: { selector: '[data-slot="radio-group"]', slot: "root", inFlex: false },
    item: { selector: '[data-slot="radio-group-item"]:nth-child(1)', slot: "item", parent: "root", inFlex: true },
    control: { selector: '[data-slot="radio-group-item"]:nth-child(1) [data-slot="radio-group-control"]', slot: "control", parent: "item", inFlex: true },
    radio: {
      selector: '[data-slot="radio-group-item"]:nth-child(1) [data-slot="radio-group-radio"]',
      slot: "radio",
      parent: "control",
      inFlex: true,
      // A radio <input> paints no text; Chromium gives it UA text styles
      paintsText: false,
      self: (c) => [
        ...(c.checked ? ["checked"] : []),
        ...(c.pointer && !c.disabled ? ["hover"] : []),
        ...(c.focusVisible ? ["focus", "focusVisible"] : []),
        ...(c.disabled ? ["disabled"] : []),
        ...(c.invalid ? ["invalid"] : []),
      ],
    },
    indicator: {
      selector: '[data-slot="radio-group-item"]:nth-child(1) [data-part="indicator"]',
      slot: "control",
      part: "indicator",
      parent: "control",
      inFlex: true,
      present: (c) => c.checked,
    },
  },
  combinations: (["light", "dark"] as const).flatMap((theme) =>
    variantCover(recipe, { orientation: "vertical", size: "md" }).flatMap((variants) =>
      STATES.map((s) => ({ theme, variants, ...s })),
    ),
  ),
  markup: (classes, c) => {
    const d = data(c.variants);
    const radio = (value: string, checked: boolean) =>
      `<label data-slot="radio-group-item" ${d} class="${classes("item", c)}">` +
      `<span data-slot="radio-group-control" ${d} class="${classes("control", c)}">` +
      `<input type="radio" name="group" value="${value}"${checked ? " checked" : ""}${c.disabled ? " disabled" : ""}` +
      `${c.invalid ? ' aria-invalid="true"' : ""} data-state="${checked ? "checked" : "unchecked"}" data-slot="radio-group-radio" ${d} class="${classes("radio", c)}">` +
      `${checked ? '<span data-part="indicator" aria-hidden="true"></span>' : ""}</span>${BOX()}</label>`;
    const group = [
      'role="radiogroup"',
      `aria-orientation="${c.variants.orientation}"`,
      ...(c.invalid ? ['aria-invalid="true"'] : []),
      ...(c.disabled ? ['aria-disabled="true"'] : []),
      'data-slot="radio-group"',
      d,
      `class="${classes("root", c)}"`,
    ];
    return `<div class="${c.theme}"><div ${group.join(" ")}>${radio("a", c.checked)}${radio("b", false)}</div></div>`;
  },
  rootStates: () => [],
  pointerTarget: "radio",
};
