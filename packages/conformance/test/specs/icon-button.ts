/**
 * IconButton as IconButton.tsx renders it: a <button> with data-state
 * (idle, loading or disabled), its variants as data-*, and either the icon
 * (data-part="icon") or, while loading, the spinner in its place. Loading
 * stays focusable (aria-disabled, aria-busy); disabled uses the attribute.
 */
import { BOX, type Combination, type ComponentSpec, data, variantCover } from "../component";
import { shipped } from "./load";

const recipe = shipped("icon-button");

export interface IconButtonCombination extends Combination {
  disabled: boolean;
  loading: boolean;
}

type State = Pick<IconButtonCombination, "disabled" | "loading" | "pointer" | "focusVisible">;

/**
 * As button's: the states the web gates off (hover and press on a disabled
 * or loading button), loading's focus ring, since loading stays focusable,
 * and disabled while loading.
 */
const STATES: State[] = [
  { disabled: false, loading: false },
  { disabled: false, loading: false, pointer: "hover" },
  { disabled: false, loading: false, pointer: "active" },
  { disabled: false, loading: false, focusVisible: true },
  { disabled: false, loading: false, focusVisible: true, pointer: "hover" },
  { disabled: true, loading: false },
  { disabled: true, loading: false, pointer: "active" },
  { disabled: false, loading: true },
  { disabled: false, loading: true, pointer: "active" },
  { disabled: false, loading: true, focusVisible: true },
  // Both: the web writes data-state="disabled", so the spinner shows on a disabled look
  { disabled: true, loading: true },
];
const IDLE = STATES[0]!;
const HOVER = STATES[1]!;
const LOADING = STATES[7]!;

const DEFAULTS = { variant: "ghost", size: "md" };
const covered = variantCover(recipe, DEFAULTS);

export const spec: ComponentSpec<IconButtonCombination> = {
  name: "icon-button",
  recipe,
  elements: {
    root: { selector: '[data-slot="icon-button"]', slot: "root", inFlex: false },
    icon: {
      selector: '[data-slot="icon-button"] [data-part="icon"]',
      slot: "root",
      part: "icon",
      parent: "root",
      inFlex: true,
      present: (c) => !c.loading,
    },
    spinner: {
      selector: '[data-slot="icon-button"] [data-part="spinner"]',
      slot: "root",
      part: "spinner",
      parent: "root",
      inFlex: true,
      present: (c) => c.loading,
    },
  },
  combinations: [
    // Every variant (the size at its default) in every state
    ...(["light", "dark"] as const).flatMap((theme) =>
      covered
        .filter((v) => v.size === DEFAULTS.size)
        .flatMap((variants) => STATES.map((s) => ({ theme, variants, ...s }))),
    ),
    // Every other size, with the icon and with the spinner
    ...(["light", "dark"] as const).flatMap((theme) =>
      covered
        .filter((v) => v.size !== DEFAULTS.size)
        .flatMap((variants) => [IDLE, LOADING].map((s) => ({ theme, variants, ...s }))),
    ),
    // Reduced motion: token transitions snap, the literal spinner keeps turning
    ...["ghost", "primary"].flatMap((variant) =>
      [IDLE, LOADING, HOVER].map((s) => ({
        theme: "light" as const,
        variants: { ...DEFAULTS, variant },
        reducedMotion: true,
        ...s,
      })),
    ),
  ],
  markup: (classes, c) => {
    const state = c.disabled ? "disabled" : c.loading ? "loading" : "idle";
    const attributes = [
      'type="button"',
      ...(c.disabled ? ["disabled"] : []),
      ...(c.loading ? ['aria-disabled="true"', 'aria-busy="true"'] : []),
      `data-state="${state}"`,
      'data-slot="icon-button"',
      data(c.variants),
      `class="${classes("root", c)}"`,
    ];
    const content = c.loading
      ? '<span data-part="spinner" aria-hidden="true"></span>'
      : `<span data-part="icon" aria-hidden="true">${BOX(10, 10)}</span>`;
    return `<div class="${c.theme}"><button aria-label="Close" ${attributes.join(" ")}>${content}</button></div>`;
  },
  // As the RN template derives them: hover and press only while neither
  // disabled nor loading (the web gates them with :enabled:not([aria-disabled="true"])),
  // loading only when not disabled (data-state), focus with focus-visible
  rootStates: (c) => {
    const inert = c.disabled || c.loading;
    return [
      ...(c.disabled ? ["disabled"] : []),
      ...(c.loading && !c.disabled ? ["loading"] : []),
      ...(!inert && c.pointer ? ["hover"] : []),
      ...(!inert && c.pointer === "active" ? ["active"] : []),
      ...(c.focusVisible ? ["focus", "focusVisible"] : []),
    ];
  },
};
