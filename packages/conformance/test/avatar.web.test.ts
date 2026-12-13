import { describeWebEquivalence } from "./component";
import { spec } from "./specs/avatar";
import { format1 } from "./specs/load";

/**
 * ADR-0001 phase 2: format 2 moved the root's vertical-align and
 * user-select and the image's object-fit into `web` (React Native's Image
 * covers its box by default: resizeMode "cover"), and made the image's
 * fade-in a structured animation with the same keyframes, duration and
 * easing tokens. The moved declarations print at the end of their rule and
 * none of them has a shorthand in the same rule, and the animation prints
 * the same `prism-fade-in var(--prism-duration-normal) var(--prism-easing-standard)`,
 * so nothing renders differently in any status.
 */
describeWebEquivalence(spec, {
  before: format1("avatar"),
  negative: {
    // The fade runs slow
    change: (r) => {
      const slots = r.slots as Record<string, Record<string, unknown>>;
      const image = slots.image!;
      const open = [{ keyframes: "fade-in", duration: "{duration.slow}", easing: "{easing.standard}" }];
      return { ...r, slots: { ...slots, image: { ...image, _open: { animation: open } } } };
    },
    combination: spec.combinations.find((c) => c.status === "revealed" && !c.reducedMotion)!,
    expected: ["image.animation-duration"],
  },
});
