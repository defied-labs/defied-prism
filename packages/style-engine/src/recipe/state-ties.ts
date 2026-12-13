import type { Rule, Segment } from "./compile";
import { specificity, type Specificity } from "./specificity";
import type { Recipe } from "./types";

/**
 * Equal-specificity ties between rules that style one element's property
 * under different conditions, and can apply together.
 *
 * Vanilla CSS, CSS Modules and native resolve such a tie by scope proximity
 * (a root -> slot rule in @scope wins), then stylesheet order. Tailwind v4
 * ignores class order: it emits utilities sorted by their variants. Each
 * candidate's variants form a set, compared as a bitmask over Tailwind's
 * variant order, so of two candidates the one holding the greatest variant
 * the other lacks comes later and wins. In that order every arbitrary variant
 * (`[&:is(…)]:`, `[&_[data-part=x]]:`, root -> slot scopes) comes after every
 * built-in one, arbitrary ones sort by their selector text, and built-ins by
 * Tailwind's registration order (`ROOT_ORDER`), then by value.
 *
 * A tie is rejected when the two targets pick different winners, or when
 * Tailwind's order can't be told statically (variants outside `ROOT_ORDER`,
 * or the same variants in another order). It is allowed when the rules set
 * the same value, can't apply together (conflicting attribute values,
 * `:enabled` vs `:disabled`, two values of one variant dimension), or when a
 * more specific rule that holds only their conditions sets the property:
 * then the tie never decides anything.
 *
 * Two rules tie when they set one longhand: a shorthand meets its longhands
 * (`border-color` and `border-top-color`), and a logical side the physical
 * one it sets in a left-to-right horizontal page (`padding-inline` and
 * `padding-left`), whatever state each is in.
 *
 * Nested instances of a component are treated as one: a part's conditions
 * on "its" slot are assumed to hold on the nearest instance.
 */

/**
 * `variants.get(root).order` in Tailwind v4.3 for the roots the recipe
 * compiler emits. A root missing here makes a tie undecidable (rejected).
 */
const ROOT_ORDER: Readonly<Record<string, number>> = {
  not: 3,
  placeholder: 11,
  even: 20,
  "focus-within": 42,
  hover: 43,
  focus: 44,
  "focus-visible": 45,
  active: 46,
  enabled: 47,
  disabled: 48,
  aria: 52,
  data: 53,
};
const FUNCTIONAL = new Set(["aria", "data"]);
const COMPOUND = new Set(["not"]);

type Value = { kind: "named" | "arbitrary"; value: string };
type Variant =
  | { kind: "arbitrary"; selector: string }
  | { kind: "static"; root: string }
  | { kind: "functional"; root: string; value: Value }
  | { kind: "compound"; root: string; inner: Variant }
  | { kind: "unknown" };

/** Tailwind's arbitrary-value decoding: `\_` is an underscore, `_` a space. */
const decode = (text: string) => text.replace(/\\_|_/g, (m) => (m === "_" ? " " : "_"));

/** The variants of a class or variant prefix, `a:[b:c]:d:utility` -> ["a", "[b:c]", "d"]. */
export function tailwindVariants(classOrPrefix: string): string[] {
  const parts: string[] = [];
  let depth = 0;
  let start = 0;
  for (let i = 0; i < classOrPrefix.length; i++) {
    const c = classOrPrefix[i];
    if (c === "[" || c === "(") depth++;
    else if (c === "]" || c === ")") depth--;
    else if (c === ":" && depth === 0) {
      parts.push(classOrPrefix.slice(start, i));
      start = i + 1;
    }
  }
  return parts;
}

function parseVariant(token: string): Variant {
  if (token.startsWith("[") && token.endsWith("]")) {
    const selector = decode(token.slice(1, -1));
    const relative = /^[>+~@]/.test(selector);
    return { kind: "arbitrary", selector: relative || selector.includes("&") ? selector : `&:is(${selector})` };
  }
  if (ROOT_ORDER[token] !== undefined && !FUNCTIONAL.has(token) && !COMPOUND.has(token)) {
    return { kind: "static", root: token };
  }
  const dash = token.indexOf("-");
  const root = token.slice(0, dash);
  const rest = token.slice(dash + 1);
  if (dash > 0 && COMPOUND.has(root)) return { kind: "compound", root, inner: parseVariant(rest) };
  if (dash > 0 && FUNCTIONAL.has(root) && rest) {
    const arbitrary = rest.startsWith("[") && rest.endsWith("]");
    return { kind: "functional", root, value: { kind: arbitrary ? "arbitrary" : "named", value: arbitrary ? decode(rest.slice(1, -1)) : rest } };
  }
  return { kind: "unknown" };
}

/** Whether Tailwind sorts a variant as built-in or arbitrary ("unknown": not modelled). */
export function variantKind(token: string): "built-in" | "arbitrary" | "unknown" {
  const variant = parseVariant(token);
  if (variant.kind === "arbitrary") return "arbitrary";
  const known = (v: Variant): boolean => v.kind !== "unknown" && (v.kind !== "compound" || known(v.inner));
  return known(variant) ? "built-in" : "unknown";
}

const sign = (a: string, b: string) => (a < b ? -1 : a > b ? 1 : 0);

/** Tailwind's `Variants.compare` for the modelled variants; null when unknown. */
function compareVariants(a: Variant, b: Variant): number | null {
  if (a.kind === "unknown" || b.kind === "unknown") return null;
  if (a.kind === "arbitrary" || b.kind === "arbitrary") {
    if (a.kind !== "arbitrary") return -1;
    if (b.kind !== "arbitrary") return 1;
    return sign(a.selector, b.selector);
  }
  const order = ROOT_ORDER[a.root]! - ROOT_ORDER[b.root]!;
  if (order !== 0) return order;
  if (a.kind === "compound" && b.kind === "compound") return compareVariants(a.inner, b.inner);
  if (a.kind === "functional" && b.kind === "functional") {
    if (a.value.kind !== b.value.kind) return a.value.kind === "arbitrary" ? 1 : -1;
    return sign(a.value.value, b.value.value);
  }
  return a.kind === b.kind ? 0 : null;
}

/**
 * Which of two classes Tailwind emits later, from their variant lists: the
 * one holding the greatest variant the other lacks. Null when not provable.
 */
export function tailwindLater(a: string[], b: string[]): "a" | "b" | null {
  const diff = [
    ...a.filter((v) => !b.includes(v)).map((token) => ({ token, owner: "a" as const })),
    ...b.filter((v) => !a.includes(v)).map((token) => ({ token, owner: "b" as const })),
  ];
  if (!diff.length) return null;
  let best = diff[0]!;
  for (const next of diff.slice(1)) {
    const c = compareVariants(parseVariant(next.token), parseVariant(best.token));
    if (c === null || (c === 0 && next.owner !== best.owner)) return null;
    if (c > 0) best = next;
  }
  return parseVariant(best.token).kind === "unknown" ? null : best.owner;
}

type Constraint =
  | { kind: "eq"; name: string; value: string }
  | { kind: "neq"; name: string; value: string }
  | { kind: "flag"; name: "enabled" | "disabled" };

const ATTRIBUTE = /^\[([\w-]+)(?:="([^"]*)")?\]$/;

/** Index just past the bracket matching the opener at `from`. */
function closing(css: string, from: number): number {
  let depth = 0;
  for (let i = from; i < css.length; i++) {
    if (css[i] === "(" || css[i] === "[") depth++;
    else if ((css[i] === ")" || css[i] === "]") && --depth === 0) return i + 1;
  }
  return css.length;
}

function topLevelComma(list: string): boolean {
  let depth = 0;
  for (const c of list) {
    if (c === "(" || c === "[") depth++;
    else if (c === ")" || c === "]") depth--;
    else if (c === "," && depth === 0) return true;
  }
  return false;
}

/**
 * What a compound selector requires of its element, as far as exclusivity
 * goes: attribute values, `:not([a="v"])`, `:enabled` / `:disabled`, and
 * single-branch `:is()`. Anything else adds no constraint (co-applicable).
 */
function constraints(css: string): Constraint[] {
  const out: Constraint[] = [];
  let i = 0;
  while (i < css.length) {
    if (css[i] === "[") {
      const end = closing(css, i);
      const m = ATTRIBUTE.exec(css.slice(i, end));
      if (m?.[2] !== undefined) out.push({ kind: "eq", name: m[1]!, value: m[2] });
      i = end;
    } else if (css[i] === ":") {
      const m = /^::?([\w-]+)(\()?/.exec(css.slice(i))!;
      const name = m[1]!;
      if (!m[2]) {
        if (name === "enabled" || name === "disabled") out.push({ kind: "flag", name });
        i += m[0].length;
        continue;
      }
      const open = i + m[0].length - 1;
      const end = closing(css, open);
      const inner = css.slice(open + 1, end - 1);
      const attribute = ATTRIBUTE.exec(inner);
      if (name === "not" && attribute?.[2] !== undefined) out.push({ kind: "neq", name: attribute[1]!, value: attribute[2] });
      else if (name === "is" && !topLevelComma(inner)) out.push(...constraints(inner));
      i = end;
    } else {
      i++;
    }
  }
  return out;
}

const conflict = (a: Constraint, b: Constraint) =>
  (a.kind === "flag" && b.kind === "flag" && a.name !== b.name) ||
  (a.kind !== "flag" &&
    b.kind !== "flag" &&
    a.name === b.name &&
    ((a.kind === "eq" && b.kind === "eq" && a.value !== b.value) || (a.kind !== b.kind && a.value === b.value)));

interface Facts {
  rule: Rule;
  index: number;
  /** Slot plus the part / pseudo-element the declaration lands on */
  target: string;
  rank: Specificity;
  scoped: boolean;
  /** Stylesheet position of the rule's selector in the vanilla target */
  position: number;
  /** element -> constraints on it */
  constraints: Map<string, Constraint[]>;
  /** `element#state` for every state condition */
  states: Set<string>;
  variants: string[];
}

function facts(rule: Rule, index: number, position: number, prefix: string): Facts {
  const byElement = new Map<string, Constraint[]>();
  const states = new Set<string>();
  const add = (element: string, segment: Segment) => {
    byElement.set(element, [...(byElement.get(element) ?? []), ...constraints(segment.css)]);
    if (segment.kind === "state") states.add(`${element}#${segment.label}`);
  };
  for (const segment of rule.scope) add("root", segment);
  let element = rule.slot === "root" ? "root" : "slot";
  let target = `slot ${rule.slot}`;
  for (const segment of rule.chain) {
    if (segment.kind === "part" || segment.label === "_placeholder") {
      element = `${element} ${segment.label}`;
      target = `${target} ${segment.label}`;
    } else {
      add(element, segment);
    }
  }
  const selector = rule.scope.length
    ? `.r${rule.scope.map((s) => s.css).join("")} .s${rule.chain.map((s) => s.css).join("")}`
    : `.s${rule.chain.map((s) => s.css).join("")}`;
  return {
    rule,
    index,
    target,
    rank: specificity(selector),
    scoped: rule.scope.length > 0,
    position,
    constraints: byElement,
    states,
    variants: tailwindVariants(prefix),
  };
}

const dimension = (r: Rule) => (r.origin === "base" ? null : r.origin.split(".", 2)[0]);

function exclusive(a: Facts, b: Facts): boolean {
  if (dimension(a.rule) !== null && dimension(a.rule) === dimension(b.rule) && a.rule.origin !== b.rule.origin) return true;
  for (const [element, list] of a.constraints) {
    const other = b.constraints.get(element) ?? [];
    if (list.some((x) => other.some((y) => conflict(x, y)))) return true;
  }
  return false;
}

const greater = (a: Specificity, b: Specificity) => {
  for (let i = 0; i < 3; i++) if (a[i] !== b[i]) return a[i]! > b[i]!;
  return false;
};

/** A more specific rule on the target and property that applies whenever both do. */
function covered(a: Facts, b: Facts, candidates: Facts[]): boolean {
  return candidates.some(
    (c) =>
      c !== a &&
      c !== b &&
      greater(c.rank, a.rank) &&
      (c.rule.origin === "base" || c.rule.origin === a.rule.origin || c.rule.origin === b.rule.origin) &&
      [...c.states].every((s) => a.states.has(s) || b.states.has(s)),
  );
}

const describe = (f: Facts) => {
  const conditions = [
    ...f.rule.scope.filter((s) => s.kind === "state").map((s) => `root${s.label}`),
    ...f.rule.chain.filter((s) => s.kind !== "variant").map((s) => s.label),
  ];
  return `(${[f.rule.origin === "base" ? "" : f.rule.origin, conditions.join(" > ")].filter(Boolean).join(" ")})`;
};

function hint(a: Facts, b: Facts): string {
  const states = [...new Set([...a.rule.chain, ...b.rule.chain].filter((s) => s.kind === "state").map((s) => s.label))];
  const inner = `{ "${a.rule.key}": … }`;
  return states.reduceRight((acc, label) => `{ "${label}": ${acc} }`, inner).slice(2, -2);
}

const PHYSICAL = ["top", "right", "bottom", "left"] as const;
/** A side keyword -> the physical sides it sets (horizontal, left to right) */
const SIDES: Readonly<Record<string, readonly string[]>> = {
  "": PHYSICAL,
  inline: ["left", "right"],
  block: ["top", "bottom"],
  "inline-start": ["left"],
  "inline-end": ["right"],
  "block-start": ["top"],
  "block-end": ["bottom"],
  ...Object.fromEntries(PHYSICAL.map((side) => [side, [side]])),
};
const SIDE = "(top|right|bottom|left|inline|block|inline-start|inline-end|block-start|block-end)";
const CORNERS: Readonly<Record<string, string>> = { "start-start": "top-left", "start-end": "top-right", "end-start": "bottom-left", "end-end": "bottom-right" };
/** Shorthand -> its longhands, for the shorthands that aren't per side */
const COMPOSITE: Readonly<Record<string, readonly string[]>> = {
  gap: ["row-gap", "column-gap"],
  outline: ["outline-width", "outline-style", "outline-color"],
  overflow: ["overflow-x", "overflow-y"],
  flex: ["flex-grow", "flex-shrink", "flex-basis"],
  "flex-flow": ["flex-direction", "flex-wrap"],
  "place-items": ["align-items", "justify-items"],
  "place-content": ["align-content", "justify-content"],
  "place-self": ["align-self", "justify-self"],
  "text-decoration": ["text-decoration-line", "text-decoration-color", "text-decoration-style", "text-decoration-thickness"],
  transition: ["property", "duration", "timing-function", "delay", "behavior"].map((p) => `transition-${p}`),
  animation: ["name", "duration", "timing-function", "delay", "iteration-count", "direction", "fill-mode", "play-state"].map((p) => `animation-${p}`),
  background: ["color", "image", "position", "size", "repeat", "attachment", "origin", "clip"].map((p) => `background-${p}`),
  font: ["family", "size", "weight", "style", "variant", "stretch"].map((p) => `font-${p}`).concat("line-height"),
};

/** The physical longhands a CSS property sets: two rules that share one can tie */
export function longhands(property: string): readonly string[] {
  const box = new RegExp(`^(margin|padding|scroll-margin|scroll-padding)(?:-${SIDE})?$`).exec(property);
  if (box) return SIDES[box[2] ?? ""]!.map((side) => `${box[1]}-${side}`);
  const inset = new RegExp(`^inset(?:-${SIDE})?$`).exec(property);
  if (inset) return SIDES[inset[1] ?? ""]!;
  const border = new RegExp(`^border(?:-${SIDE})?(?:-(width|style|color))?$`).exec(property);
  if (border) {
    const kinds = border[2] ? [border[2]] : ["width", "style", "color"];
    return SIDES[border[1] ?? ""]!.flatMap((side) => kinds.map((kind) => `border-${side}-${kind}`));
  }
  if (property === "border-radius") return Object.values(CORNERS).map((c) => `border-${c}-radius`);
  const corner = /^border-(start-start|start-end|end-start|end-end)-radius$/.exec(property);
  if (corner) return [`border-${CORNERS[corner[1]!]}-radius`];
  return COMPOSITE[property] ?? [property];
}

export interface StateTie {
  /** The two rules, in stylesheet order */
  rules: [Rule, Rule];
  /** The winner when both apply: vanilla CSS / native, and Tailwind (null: not provable) */
  vanilla: Rule;
  tailwind: Rule | null;
  message: string;
}

/** Every tie vanilla CSS and Tailwind may resolve differently (see the module comment). */
export function findStateTies(recipe: Recipe, rules: Rule[], tailwindPrefix: (rule: Rule) => string): StateTie[] {
  const positions = new Map<string, number>();
  const groups = new Map<string, Facts[]>();
  for (const [index, rule] of rules.entries()) {
    const selector = `${rule.slot}|${rule.scope.map((s) => s.css).join("")}|${rule.chain.map((s) => s.css).join("")}`;
    if (!positions.has(selector)) positions.set(selector, positions.size);
    const f = facts(rule, index, positions.get(selector)!, tailwindPrefix(rule));
    // One group per longhand: a rule covering a tie must set that longhand too
    for (const longhand of longhands(rule.property)) {
      const key = `${f.target}|${longhand}`;
      groups.set(key, [...(groups.get(key) ?? []), f]);
    }
  }
  // A pair sharing several longhands is reported once
  const reported = new Set<string>();
  return [...groups.values()].flatMap((group) =>
    group.flatMap((a, i) =>
      group.slice(i + 1).flatMap((b) => {
        const pair = `${a.index}|${b.index}`;
        if (reported.has(pair)) return [];
        const tie = checkPair(recipe, a, b, group);
        if (!tie) return [];
        reported.add(pair);
        return [tie];
      }),
    ),
  );
}

/** Throws on the first tie vanilla CSS and Tailwind may resolve differently. */
export function assertStateTiesOrdered(recipe: Recipe, rules: Rule[], tailwindPrefix: (rule: Rule) => string): void {
  const [tie] = findStateTies(recipe, rules, tailwindPrefix);
  if (tie) throw new Error(tie.message);
}

const later = (a: Facts, b: Facts) => (a.position - b.position || a.index - b.index) > 0;

const properties = (a: Facts, b: Facts) =>
  a.rule.property === b.rule.property ? `"${a.rule.property}"` : `"${a.rule.property}" and "${b.rule.property}"`;

function checkPair(recipe: Recipe, a: Facts, b: Facts, group: Facts[]): StateTie | null {
  // One selector, one CSS rule: declaration order decides, as compile.ts's
  // shorthand check requires (a shorthand after its longhand is rejected there)
  if (a.position === b.position) return null;
  if (a.rule.value === b.rule.value || greater(a.rank, b.rank) || greater(b.rank, a.rank)) return null;
  if (exclusive(a, b) || covered(a, b, group)) return null;
  // Scope proximity first: a root -> slot rule in @scope beats an unscoped one whatever the order
  const vanilla = a.scoped !== b.scoped ? (a.scoped ? a : b) : later(a, b) ? a : b;
  const owner = tailwindLater(a.variants, b.variants);
  const tailwind = owner === null ? null : owner === "a" ? a : b;
  if (tailwind === vanilla) return null;
  const [first, second] = later(a, b) ? [b, a] : [a, b];
  const why =
    tailwind === null
      ? "Tailwind's order for them can't be told statically"
      : `vanilla CSS picks ${describe(vanilla)} (${vanilla.scoped ? "@scope" : "later in the stylesheet"}) ` +
        `but Tailwind picks ${describe(tailwind)} (it orders utilities by their variants, not by class order)`;
  return {
    rules: [first.rule, second.rule],
    vanilla: vanilla.rule,
    tailwind: tailwind?.rule ?? null,
    message:
      `[prism] Recipe "${recipe.name}": ${properties(first, second)} on ${a.target} ${first.rule.property === second.rule.property ? "is" : "are"} set by ${describe(first)} and ${describe(second)} ` +
      `at equal specificity (${a.rank.join(",")}), and both can apply. When they do, ${why}. ` +
      `Set it for both at once — add a combined rule: ${hint(first, second)}.`,
  };
}
