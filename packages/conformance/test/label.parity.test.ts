import { describeParity } from "./component";
import { spec } from "./specs/label";

/**
 * ADR-0001 D8 V9 for Label: the root, with and without its required
 * asterisk (its own color, the rest inherited), agree with the browser in
 * every size, dimmed, and both themes.
 */
describeParity(spec, {
  compared: 180,
  negative: {
    // The asterisk loses its color and inherits the label's: wherever it is rendered
    wrong: (n) => ({ ...n, rules: n.rules.filter((r) => r.target.part !== "required-indicator") }),
    expected: { "required.color": 6 },
  },
});
