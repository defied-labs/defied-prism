import { themes } from "@defied/prism-tokens";

import { describeWebEquivalence } from "./component";
import { type RadioGroupCombination, spec } from "./specs/radio-group";
import { format1 } from "./specs/load";

/** color.danger-solid (#rrggbb) as the harness reports computed colors, per theme */
const dangerSolid = (theme: keyof typeof themes) => {
  const [r, g, b] = [1, 3, 5].map((i) => Number.parseInt(themes[theme]["danger-solid"].slice(i, i + 2), 16));
  return `rgba(${r}, ${g}, ${b}, 1)`;
};

/** Checked and invalid, with no enabled hover above them (hover's selector outranks both) */
const checkedInvalid = (c: RadioGroupCombination) => c.checked && c.invalid && (!c.pointer || c.disabled);

/** Every computed property border-color sets, physical and logical */
const BORDER_COLORS = ["top", "right", "bottom", "left", "block-start", "block-end", "inline-start", "inline-end"].map(
  (side) => `border-${side}-color`,
);

/**
 * ADR-0001 phase 2: format 2 moved the radio's appearance reset and both
 * cursors into `web`, and made the radio's transitions, its focus ring and
 * the indicator's fade-in structured values. The structured values compile
 * to the same CSS as the strings they replaced; the web declarations print
 * at the end of their rule, and none of them shares a shorthand with
 * another declaration there.
 *
 * One documented, intended exception: the checked and invalid radio.
 * `_checked` and `_invalid` are equally specific; vanilla CSS takes the
 * later `_invalid` (the danger border), but Tailwind emits arbitrary
 * variants (`[&:is(:checked,…)]:`) after `aria-invalid:`, so in format 1 a
 * checked, invalid radio kept its primary border in Tailwind only. Format 2
 * states the danger border in a `_checked > _invalid` rule: Tailwind now
 * renders what vanilla CSS (and the native resolver) always did. Below,
 * format 1's checked, invalid radio must have the danger border in Tailwind
 * (the fix); vanilla CSS must match format 1 unchanged, as it always had the
 * danger border. An enabled hover outranks both rules and keeps its own
 * border either way.
 */
describeWebEquivalence(spec, {
  before: format1("radio-group"),
  expectChange: {
    change: (element, values, c) =>
      element === "radio" && checkedInvalid(c)
        ? { ...values, ...Object.fromEntries(BORDER_COLORS.map((p) => [p, dangerSolid(c.theme)])) }
        : values,
    // checked + invalid at rest, and disabled under the pointer: 2 states x 3 variant sets x 2 themes
    count: 12,
    targets: ["tailwind"],
  },
  negative: {
    // The checked radio fills with the danger color
    change: (r) => {
      const slots = r.slots as Record<string, Record<string, unknown>>;
      const radio = slots.radio!;
      const checked = radio._checked as Record<string, unknown>;
      return { ...r, slots: { ...slots, radio: { ...radio, _checked: { ...checked, background: "{color.danger-solid}" } } } };
    },
    combination: spec.combinations.find((c) => c.checked && !c.pointer && !c.focusVisible && !c.disabled && !c.invalid && !c.reducedMotion)!,
    // The fill is the radio's own; the indicator above it keeps its color
    expected: ["radio.background-color"],
  },
});
