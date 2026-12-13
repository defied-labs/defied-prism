import { describeParity } from "./component";
import { spec } from "./specs/empty-state";

/**
 * ADR-0001 D8 V9 for EmptyState: the root and its icon, title, description
 * and actions agree with the browser in both sizes and both themes.
 */
describeParity(spec, {
  compared: 292,
  negative: {
    // The icon's circle loses its muted fill
    wrong: (n) => ({
      ...n,
      rules: n.rules.map((r) => (r.target.slot === "icon" && "backgroundColor" in r.style ? { ...r, style: { ...r.style, backgroundColor: "{color.bg}" } } : r)),
    }),
    expected: { "icon.backgroundColor": 4 },
  },
});
