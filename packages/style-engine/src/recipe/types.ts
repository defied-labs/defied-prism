import type { StructuredValue } from "./structured";

/**
 * Recipes: the CSS-target-agnostic style contract of a component.
 *
 * A recipe is plain JSON. Values are literal CSS, optionally containing
 * token references such as "{color.primary}". Every compiler (CSS Modules,
 * vanilla CSS, Tailwind) emits the *same* declarations — only the delivery
 * mechanism differs.
 *
 * A component is made of slots: `base` styles the root slot, `slots` the
 * others (e.g. a dialog's overlay and content). Each slot element gets its
 * own class and carries the component's variant `data-*` attributes.
 *
 * Declaration keys:
 *   - `background`, `paddingInline`, …  CSS properties (camelCase)
 *   - `_hover`, `_focusVisible`, …       interaction/state selectors
 *   - `part:icon`                        a `[data-part="icon"]` descendant
 *   - `slot:content`                     (variant blocks only) another slot
 */

export const RECIPE_STATES = {
  _hover: {
    css: ':hover:enabled:not([aria-disabled="true"])',
    tailwind: "enabled:not-aria-disabled:hover:",
  },
  _active: {
    css: ':active:enabled:not([aria-disabled="true"])',
    tailwind: "enabled:not-aria-disabled:active:",
  },
  _focus: { css: ":focus", tailwind: "focus:" },
  _focusVisible: { css: ":focus-visible", tailwind: "focus-visible:" },
  _disabled: { css: ":disabled", tailwind: "disabled:" },
  _ariaDisabled: { css: '[aria-disabled="true"]', tailwind: "aria-disabled:" },
  _loading: {
    css: '[data-state="loading"]',
    tailwind: "data-[state=loading]:",
  },
  _open: { css: '[data-state="open"]', tailwind: "data-[state=open]:" },
  _closed: { css: '[data-state="closed"]', tailwind: "data-[state=closed]:" },
  /** A collapsible region shrunk to a rail or hidden (sidebar), as opposed to an overlay `_closed`. */
  _collapsed: { css: '[data-state="collapsed"]', tailwind: "data-[state=collapsed]:" },
  /** Hover on any element (links, rows); `_hover` only matches enabled form controls. */
  _hoverAny: {
    css: ':hover:not([aria-disabled="true"])',
    tailwind: "not-aria-disabled:hover:",
  },
  /** Native `:checked` or `aria-checked="true"` (switches, menu items). */
  _checked: {
    css: ':is(:checked,[aria-checked="true"])',
    tailwind: "[&:is(:checked,[aria-checked=true])]:",
  },
  _indeterminate: {
    css: ':is(:indeterminate,[aria-checked="mixed"])',
    tailwind: "[&:is(:indeterminate,[aria-checked=mixed])]:",
  },
  /** A trigger whose popup is open (`aria-expanded="true"`). */
  _expanded: { css: '[aria-expanded="true"]', tailwind: "aria-expanded:" },
  /** Focus anywhere inside (block-link cards, composite rows). */
  _focusWithin: { css: ":focus-within", tailwind: "focus-within:" },
  /** Current item in a set: page, step, date (`aria-current` other than "false"). */
  _current: {
    css: ':is([aria-current]:not([aria-current="false"]))',
    tailwind: "[&:is([aria-current]:not([aria-current=false]))]:",
  },
  /** Every other sibling (table stripes). */
  _even: { css: ":nth-child(even)", tailwind: "even:" },
  _selected: { css: '[aria-selected="true"]', tailwind: "aria-selected:" },
  _highlighted: { css: "[data-highlighted]", tailwind: "data-highlighted:" },
  /** A pointer is dragging the control (slider thumbs). */
  _dragging: { css: "[data-dragging]", tailwind: "data-dragging:" },
  /** An element swapping into or out of view (a tab panel sliding in or out). */
  _entering: { css: '[data-swap="enter"]', tailwind: "data-[swap=enter]:" },
  _exiting: { css: '[data-swap="exit"]', tailwind: "data-[swap=exit]:" },
  /** One of a set that isn't the current one (an unselected tab panel). */
  _inactive: { css: '[data-state="inactive"]', tailwind: "data-[state=inactive]:" },
  /** A container whose children are mid-slide (tabs while panels move). */
  _sliding: { css: "[data-sliding]", tailwind: "data-sliding:" },
  _invalid: { css: '[aria-invalid="true"]', tailwind: "aria-invalid:" },
  _horizontal: {
    css: '[data-orientation="horizontal"]',
    tailwind: "data-[orientation=horizontal]:",
  },
  _vertical: {
    css: '[data-orientation="vertical"]',
    tailwind: "data-[orientation=vertical]:",
  },
  /**
   * A right-to-left page (a dir="rtl" ancestor or the element's own), for what
   * logical properties can't express: a physical translate, a gradient's angle.
   * The attribute, not :dir(rtl): bundlers targeting browsers before :dir()
   * (Vite's defaults) rewrite it as :lang(ar, he, …), which follows the
   * language instead. In return a dir="ltr" element inside an rtl page
   * matches (any rtl ancestor does), and dir="auto" or a direction set only
   * in CSS isn't seen.
   * Not Tailwind's `rtl:`, whose :where() adds no specificity: this weighs what
   * the vanilla rule does.
   */
  _rtl: { css: ':is([dir="rtl"], [dir="rtl"] *)', tailwind: "[&:is([dir=rtl],[dir=rtl]_*)]:" },
  _placeholder: { css: "::placeholder", tailwind: "placeholder:" },
} as const;

export type RecipeState = keyof typeof RECIPE_STATES;

export type Declarations = {
  /**
   * A CSS value string, a nested block (state, part, slot, web), or for
   * transition / animation / boxShadow / outline / transform a structured
   * value (ADR-0001 D2).
   */
  [key: string]: string | Declarations | StructuredValue;
};

export interface Recipe {
  /** Component name (kebab-case); the vanilla CSS class is `prism-<name>`. */
  name: string;
  /**
   * The lowest reader version that can compile this recipe; a reader refuses
   * one above its MAX_RECIPE_FORMAT. 2 when the recipe uses any format-2
   * construct (ADR-0001 §1): a `web` block, a structured value, or a root ->
   * slot rule. Absent (or 1) means format 1. Compound variants will be format 3.
   */
  format?: 1 | 2;
  /** Root slot. */
  base: Declarations;
  /** Other slots, keyed by camelCase name. */
  slots?: Record<string, Declarations>;
  /** dimension -> value -> declarations, e.g. variant.primary, size.sm */
  variants?: Record<string, Record<string, Declarations>>;
  defaultVariants?: Record<string, string>;
}

/** Class names for one slot in the Tailwind target. */
export interface SlotClasses {
  base: string;
  variants: Record<string, Record<string, string>>;
}
