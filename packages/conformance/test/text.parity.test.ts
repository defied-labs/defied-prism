import { describeParity } from "./component";
import { spec } from "./specs/text";

/**
 * ADR-0001 D8 V9 for Text: every size, tone, weight and truncate (its
 * overflow; the ellipsis is web-only), every size with every tone and every
 * weight, as a <p>, <span> and <div>, agree with the browser in both themes.
 */
describeParity(spec, {
  compared: 2442,
  negative: {
    // Lead copy loses its roomier leading: at every size, as every element, in both themes
    wrong: (n) => ({
      ...n,
      rules: n.rules.map((r) => (r.when.variants?.tone === "lead" ? { ...r, style: { ...r.style, lineHeight: "{leading.normal}" } } : r)),
    }),
    expected: { "root.lineHeight": 24 },
  },
});
