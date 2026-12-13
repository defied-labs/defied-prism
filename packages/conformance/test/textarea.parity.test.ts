import { describeParity } from "./component";
import { spec } from "./specs/textarea";

/**
 * ADR-0001 D8 V9 for Textarea: every variant, size, resize (web-only: it
 * must change nothing native compares) and full width, both themes, hover,
 * focus-visible, invalid and disabled alone and together, the hover the web
 * gates off on a disabled or aria-disabled textarea, focus by a mouse
 * press, reduced motion, and the ::placeholder color (the states are
 * Input's: see specs/input.ts).
 */
describeParity(spec, {
  compared: 8816,
  negative: {
    // The placeholder takes the text color, and the small size loses its block padding
    wrong: (n) => ({
      ...n,
      rules: n.rules.map((r) => {
        if (r.style.placeholderColor) return { ...r, style: { ...r.style, placeholderColor: "{color.fg}" } };
        if (r.when.variants?.size === "sm") return { ...r, style: { ...r.style, paddingBlock: "0" } };
        return r;
      }),
    }),
    // Every combination (2 themes x 7 variant sets x 16 states + 2 reduced
    // motion = 226), and the 32 with size=sm (2 themes x 16 states)
    expected: {
      "root.placeholderColor": spec.combinations.length,
      "root.paddingTop": spec.combinations.filter((c) => c.variants.size === "sm").length,
      "root.paddingBottom": spec.combinations.filter((c) => c.variants.size === "sm").length,
    },
  },
});
