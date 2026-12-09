/**
 * Recipe-level portability checks: combinations of individually portable
 * declarations that web CSS and React Native resolve differently. A
 * per-declaration check can't see these; each one here was a silent
 * divergence found by rendering both sides.
 */
import { specificity, type Specificity } from "./specificity";
import { RECIPE_STATES, type RecipeState } from "./types";

export interface Declared {
  slot: string;
  origin: string;
  /** States and parts leading to the declaration */
  path: string[];
  property: string;
  value: unknown;
  /** Walk order, which is CSS source order within a block */
  seq: number;
  /** False when the declaration is already undecided on its own */
  portable: boolean;
}

export interface RelationIssue {
  declaration: Declared;
  reason: string;
}

const SIDES = ["Top", "Right", "Bottom", "Left"];

/**
 * Property -> the properties Yoga prefers over it regardless of order: a
 * shorthand's longhands, and for a physical side its logical side (Yoga
 * reads Start before Left in a row; RN apps are LTR unless I18nManager flips them).
 */
const SHORTHANDS: Record<string, string[]> = {
  borderWidth: [...SIDES.map((s) => `border${s}Width`), "borderInlineStartWidth", "borderInlineEndWidth"],
  borderColor: SIDES.map((s) => `border${s}Color`),
  borderRadius: ["TopLeft", "TopRight", "BottomLeft", "BottomRight"].map((c) => `border${c}Radius`),
  gap: ["rowGap", "columnGap"],
  inset: ["top", "right", "bottom", "left", "insetInline", "insetInlineStart", "insetInlineEnd", "insetBlock"],
  insetInline: ["left", "right", "insetInlineStart", "insetInlineEnd"],
  ...Object.fromEntries(
    ["padding", "margin"].flatMap((box) => [
      [box, [...SIDES, "Inline", "Block", "InlineStart", "InlineEnd", "BlockStart", "BlockEnd"].map((s) => box + s)],
      [`${box}Inline`, ["Left", "Right", "InlineStart", "InlineEnd"].map((s) => box + s)],
      [`${box}Block`, ["Top", "Bottom", "BlockStart", "BlockEnd"].map((s) => box + s)],
      [`${box}Left`, [`${box}InlineStart`]],
      [`${box}Right`, [`${box}InlineEnd`]],
    ]),
  ),
  borderLeftWidth: ["borderInlineStartWidth"],
  borderRightWidth: ["borderInlineEndWidth"],
  left: ["insetInlineStart"],
  right: ["insetInlineEnd"],
};

const FLEX_CONTAINER = new Set(["flexDirection", "flexWrap", "alignItems", "alignContent", "justifyContent", "gap", "rowGap", "columnGap"]);
const BORDER_WIDTH = new Set(["borderWidth", ...SIDES.map((s) => `border${s}Width`), "borderInlineStartWidth", "borderInlineEndWidth"]);

/** The element a declaration styles: its slot, or a part inside it. */
const element = (d: Declared) => [d.slot, ...d.path.filter((p) => p.startsWith("part:"))].join(" > ");
const dimension = (origin: string) => (origin === "base" ? null : origin.slice(0, origin.indexOf(".")));

/** Values of one variant dimension are never active together. */
function coApply(a: Declared, b: Declared): boolean {
  return a.origin === b.origin || dimension(a.origin) !== dimension(b.origin) || dimension(a.origin) === null;
}

/**
 * The specificity of the vanilla selector a declaration compiles to (class
 * names don't matter, only their count): `.slot`, a variant's attribute,
 * each state's selector, ` [data-part]`, and for a root -> slot rule the
 * root's conditions followed by ` .slot`.
 */
function rankOf(d: Declared): Specificity {
  const attr = d.origin === "base" ? "" : "[data-v]";
  const [head, ...rest] = d.path;
  // A variant's top-level `slot:` puts the attribute on the slot itself;
  // otherwise it sits on the element the walk starts from
  let selector = `.s${attr}`;
  for (const segment of head?.startsWith("slot:") ? rest : d.path) {
    if (segment.startsWith("_")) selector += RECIPE_STATES[segment as RecipeState]?.css ?? "";
    else if (segment.startsWith("part:")) selector += " [data-part]";
    else if (segment.startsWith("slot:")) selector += " .s";
  }
  return specificity(selector);
}

/** A root -> slot rule (a `slot:` below a root state), which CSS puts in @scope */
const scoped = (d: Declared) => d.path.some((p, i) => i > 0 && p.startsWith("slot:"));

/**
 * Does `a` win the CSS cascade over `b` on the same element? Specificity,
 * then scope proximity (a scoped declaration beats an unscoped one), then
 * source order.
 */
function outranks(a: Declared, b: Declared): boolean {
  const [x, y] = [rankOf(a), rankOf(b)];
  for (let i = 0; i < 3; i++) if (x[i] !== y[i]) return x[i]! > y[i]!;
  if (scoped(a) !== scoped(b)) return scoped(a);
  return a.seq > b.seq;
}

function byElement(declarations: Declared[]): Map<string, Declared[]> {
  const groups = new Map<string, Declared[]>();
  for (const d of declarations) groups.set(element(d), [...(groups.get(element(d)) ?? []), d]);
  return groups;
}

/** `outer` applies wherever `inner` does: same or base origin, and a state/part path prefix. */
function covers(outer: Declared, inner: Declared): boolean {
  const prefix = outer.path.every((p, i) => inner.path[i] === p);
  return prefix && (outer.origin === "base" || outer.origin === inner.origin);
}

function shorthandConflicts(group: Declared[]): RelationIssue[] {
  return group.filter((d) => d.portable).flatMap((long) => {
    const short = group.find(
      (s) => s.portable && SHORTHANDS[s.property]?.includes(long.property) && coApply(s, long) && outranks(s, long),
    );
    if (!short) return [];
    const reason = `${long.property} under a later ${short.property}: web applies ${short.property}, native keeps ${long.property}`;
    return [{ declaration: long, reason }];
  });
}

function flexWithoutFlex(group: Declared[]): RelationIssue[] {
  // grid counts too: its own `display` is already reported as undecided
  const LAYOUT = ["flex", "inline-flex", "grid", "inline-grid"];
  const isLayout = (d: Declared) => d.property === "display" && LAYOUT.includes(String(d.value));
  return group
    .filter((d) => d.portable && FLEX_CONTAINER.has(d.property))
    .filter((d) => !group.some((f) => isLayout(f) && covers(f, d)))
    .map((d) => ({ declaration: d, reason: "needs display: flex on this element: web lays it out as a block" }));
}

function borderWithoutStyle(group: Declared[]): RelationIssue[] {
  // A style only helps where it applies too: one set under a state leaves the rest unstyled on web
  const styles = group.filter((d) => /^border([A-Z][a-z]+)?Style$/.test(d.property));
  return group
    .filter((d) => d.portable && BORDER_WIDTH.has(d.property) && d.value !== "0")
    .filter((d) => !styles.some((style) => covers(style, d)))
    .map((d) => ({ declaration: d, reason: "needs borderStyle: web draws no border without one, native draws solid" }));
}

/** Web lets a child opt back in with `auto`; RN's "none" blocks the whole subtree. */
function pointerEventsUnderNone(declarations: Declared[]): RelationIssue[] {
  const rootNone = declarations.some((d) => element(d) === "root" && d.property === "pointerEvents" && d.value === "none");
  if (!rootNone) return [];
  return declarations
    .filter((d) => d.portable && element(d) !== "root" && d.property === "pointerEvents" && d.value === "auto")
    .map((d) => ({ declaration: d, reason: "pointerEvents auto under a none root: native blocks the whole subtree" }));
}

export function relationIssues(declarations: Declared[]): RelationIssue[] {
  const groups = [...byElement(declarations).values()];
  return [
    ...groups.flatMap(shorthandConflicts),
    ...groups.flatMap(flexWithoutFlex),
    ...groups.flatMap(borderWithoutStyle),
    ...pointerEventsUnderNone(declarations),
  ];
}
