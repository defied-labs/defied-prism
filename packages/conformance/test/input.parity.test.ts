import { describeParity } from "./component";
import { fieldStates, spec } from "./specs/input";

/**
 * ADR-0001 D8 V9 for Input: every variant, size and full width, both
 * themes, hover, focus-visible, invalid and disabled alone and together
 * (which border wins; invalid with focus-visible and hover at once), the
 * hover the web gates off on a disabled or aria-disabled input, focus by a
 * mouse press (Chromium shows the focus ring then too, which is why the RN
 * template feeds focusVisible on every focus), reduced motion, and the
 * ::placeholder color.
 */
describeParity(spec, {
  compared: 5842,
  negative: {
    // The placeholder takes the text color, and invalid loses its border
    wrong: (n) => ({
      ...n,
      rules: n.rules.flatMap((r) => {
        if (r.style.placeholderColor) return [{ ...r, style: { ...r.style, placeholderColor: "{color.fg}" } }];
        if (r.when.root?.includes("invalid")) return [];
        return [r];
      }),
    }),
    // Every placeholder, and every side of each invalid border that hover doesn't override
    expected: {
      "root.placeholderColor": spec.combinations.length,
      ...Object.fromEntries(
        ["Top", "Right", "Bottom", "Left"].map((side) => [
          `root.border${side}Color`,
          spec.combinations.filter((c) => c.invalid && !fieldStates(c).includes("hover")).length,
        ]),
      ),
    },
  },
});
