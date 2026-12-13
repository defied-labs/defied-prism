import { describeWebEquivalence, withoutTransition } from "./component";
import { spec } from "./specs/icon-button";
import { format1 } from "./specs/load";

/**
 * ADR-0001 phase 2: format 2 moved user-select and the cursors into `web`,
 * and ghost's `color: inherit` too (no other rule colors the root in ghost,
 * so native text inherits the same color); made the transition, the focus
 * ring and the spinner's animation structured (0.7s is now 700ms) and split
 * the spinner's border-color shorthand into per-side longhands. Web
 * declarations print at the end of their rule; none of these reorders
 * crosses a shorthand of the same property, so nothing renders differently,
 * with one documented exception:
 *
 * format 1 transitioned box-shadow too. IconButton sets none itself (only a
 * shadow added through className animated) and native can't animate one, so
 * format 2 drops it. The root's transition-* lists must equal format 1's minus exactly that
 * entry, in every combination.
 *
 * Format 2 also sets the root's weight to regular. Format 1 left it to the
 * page: vanilla CSS gave the control the UA's 400, Tailwind's preflight
 * inherited the page's. In Tailwind, format 1 is measured on a regular-weight
 * page (beforePage), so it shows what format 2 now pins everywhere.
 */
describeWebEquivalence(spec, {
  before: format1("icon-button"),
  beforePage: { style: "font-weight:400", targets: ["tailwind"] },
  expectChange: {
    change: (element, values) => (element === "root" ? withoutTransition(values, "box-shadow") : values),
    // Every combination: 132
    count: 132,
  },
  negative: {
    // The spinner closes its gap, and loading loses its wait cursor: the only
    // declaration of [data-state="loading"], so this also proves the markup's
    // data-state reached the page (without it, format 1 has no wait cursor
    // either, and the cursor wouldn't differ)
    change: (r) => {
      const base = r.base as Record<string, Record<string, unknown>>;
      const { _loading: _, ...rest } = base;
      return { ...r, base: { ...rest, "part:spinner": { ...base["part:spinner"]!, borderRightColor: "currentColor" } } };
    },
    combination: spec.combinations.find((c) => c.loading && !c.disabled && !c.pointer)!,
    // The cursor on the root and, inherited, on the spinner; Chromium reports
    // the physical side and its logical alias
    expected: ["root.cursor", "spinner.cursor", "spinner.border-inline-end-color", "spinner.border-right-color"],
  },
});
