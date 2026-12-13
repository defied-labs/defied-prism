import { describeParity } from "./component";
import { spec } from "./specs/code";

/**
 * ADR-0001 D8 V9 for Code: its pill (fill, border, radius, em paddings
 * against its own 0.85em font size) and text agree with the browser in both
 * themes. Line height isn't declared for native: it inherits, as `inherit`
 * makes it on the web.
 */
describeParity(spec, {
  compared: 54,
  negative: {
    // The pill takes the page background instead of the muted fill
    wrong: (n) => ({
      ...n,
      rules: n.rules.map((r) => ("backgroundColor" in r.style ? { ...r, style: { ...r.style, backgroundColor: "{color.bg}" } } : r)),
    }),
    expected: { "root.backgroundColor": 2 },
  },
});
