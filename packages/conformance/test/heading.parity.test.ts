import { describeParity } from "./component";
import { spec } from "./specs/heading";

/**
 * ADR-0001 D8 V9 for Heading: every size (font size, leading, weight, em
 * letter spacing) at every level (<h1>-<h6>, each with its own UA margin,
 * font size and weight to override) and both themes agree with the browser.
 */
describeParity(spec, {
  compared: 720,
  negative: {
    // xs is set bold instead of semibold: at each level, in both themes
    wrong: (n) => ({
      ...n,
      rules: n.rules.map((r) => (r.when.variants?.size === "xs" ? { ...r, style: { ...r.style, fontWeight: "{weight.bold}" } } : r)),
    }),
    expected: { "root.fontWeight": 12 },
  },
});
