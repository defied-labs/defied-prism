import { resolveTokenRefs, type TokenPath } from "@defied/prism-tokens";

import { specificity } from "./specificity";
import { assertStateTiesOrdered } from "./state-ties";
import { serializeStructured, STRUCTURED_PROPERTIES } from "./structured";
import { tailwindUtility } from "./tailwind-utilities";
import {
  RECIPE_STATES,
  type Declarations,
  type Recipe,
  type RecipeState,
  type SlotClasses,
} from "./types";

export interface Segment {
  kind: "state" | "part" | "variant";
  css: string;
  /**
   * Tailwind variant prefix. A variant's is `data-[size=sm]:` although the
   * lookup table already selects it: it gives the class the attribute's
   * specificity, as in vanilla CSS.
   */
  tailwind: string;
  label: string;
}

export interface Rule {
  slot: string;
  /** "base" or "<dimension>.<value>" */
  origin: string;
  /**
   * Conditions on the root element for a root -> slot rule (ADR-0001 D3.2):
   * `_checked: { "slot:track": … }` styles the track while the root is
   * checked. Empty for every other rule.
   */
  scope: Segment[];
  chain: Segment[];
  /** CSS name (kebab-case) */
  property: string;
  /** CSS value, token references resolved to variables */
  value: string;
  /** Set when the value is exactly one token reference, e.g. `{color.primary}`. */
  token?: TokenPath;
  /** The recipe's own key and value (camelCase, structured values unserialized). */
  key: string;
  raw: unknown;
  /** Declared inside a `web` block. */
  web: boolean;
}

export const ROOT_SLOT = "root";

/** Properties whose name extends another's without being its longhand. */
const NOT_LONGHANDS = new Set([
  "border-radius",
  "border-spacing",
  "border-collapse",
  "outline-offset",
  "text-underline-offset",
]);

const kebab = (property: string) =>
  property.startsWith("--")
    ? property
    : property.replace(/[A-Z]/g, (c) => `-${c.toLowerCase()}`);

const CAMEL = /^[a-z][a-zA-Z0-9]*$/;
/** Variant values become `data-*` values, `<dimension>.<value>` origins and Tailwind classes */
const VARIANT_VALUE = /^[a-zA-Z0-9][a-zA-Z0-9_-]*$/;
/** Inside a Tailwind arbitrary variant, "_" means a space unless escaped */
const tailwindEscape = (value: string) => value.replace(/_/g, "\\_");

/** Platform block keys reserved until an ADR defines them (ADR-0001 D5). */
/** Keys held back for future per-platform blocks (ADR-0001 D5). */
export const RESERVED_PLATFORM_KEYS: ReadonlySet<string> = new Set(["native", "ios", "android", "windows", "macos"]);

/** A nested declaration block: a plain object, never null or an array. */
export const isBlock = (value: unknown): value is Declarations =>
  typeof value === "object" && value !== null && !Array.isArray(value);

const labels = (segments: Segment[]) => segments.map((s) => s.label).join(">");

const sameTarget = (a: Rule, b: Rule) =>
  a.slot === b.slot &&
  a.origin === b.origin &&
  a.property === b.property &&
  labels(a.scope) === labels(b.scope) &&
  labels(a.chain) === labels(b.chain);

/** Where `slot:` may appear inside a block: on the root, at the top level of a state block (D3.2). */
const scopesSlots = (slot: string, chain: Segment[]) =>
  slot === ROOT_SLOT &&
  chain.some((s) => s.kind === "state") &&
  chain.every((s) => s.kind === "state" || s.kind === "variant");

interface Place {
  slot: string;
  origin: string;
  chain: Segment[];
  scope: Segment[];
  inWeb: boolean;
}

interface Context {
  tokens: Set<TokenPath>;
  slots: readonly string[];
  /**
   * Web output (false): a web rule replaces the portable rule it overrides.
   * Native lowering (true): both are kept, web rules flagged, so emission
   * order still matches the CSS while native can drop the web ones.
   */
  keepWeb: boolean;
}

function flatten(declarations: Declarations, at: Place, ctx: Context, out: Rule[]): void {
  const { slot, origin, chain, scope, inWeb } = at;
  const webBlocks: Declarations[] = [];
  for (const [key, value] of Object.entries(declarations)) {
    const where = `${origin}${slot === ROOT_SLOT ? "" : ` (slot ${slot})`}`;
    if (key === "web") {
      if (inWeb) throw new Error(`[prism] "web" blocks can't be nested (${where}).`);
      if (!isBlock(value)) {
        throw new Error(`[prism] "web" in ${where} must be an object.`);
      }
      webBlocks.push(value as Declarations);
    } else if (RESERVED_PLATFORM_KEYS.has(key)) {
      throw new Error(
        `[prism] "${key}" in ${where} is reserved for a future platform block; use "web" for web-only styles.`,
      );
    } else if ((key.startsWith("_") || key.startsWith("part:") || key.startsWith("slot:")) && chain.some((s) => s.label === "_placeholder")) {
      // Browsers drop `::placeholder:hover`, `::placeholder [data-part]`, … as invalid
      throw new Error(`[prism] "${key}" can't be nested in _placeholder (${where}).`);
    } else if (key.startsWith("_")) {
      const state = RECIPE_STATES[key as RecipeState];
      if (!state) {
        throw new Error(
          `[prism] Unknown state "${key}" in ${where}. Known: ${Object.keys(RECIPE_STATES).join(", ")}. ` +
            `Update @defied/prism-cli, or use a recipe written for this version.`,
        );
      }
      if (!isBlock(value)) {
        throw new Error(`[prism] State "${key}" in ${where} must be an object.`);
      }
      flatten(value as Declarations, { ...at, chain: [...chain, { kind: "state", ...state, label: key }] }, ctx, out);
    } else if (key.startsWith("part:")) {
      if (scope.length) {
        // Tailwind can only exclude nested instances at the slot: the part would leak into them
        throw new Error(`[prism] "${key}" in ${where}: parts aren't supported inside a root -> slot rule yet.`);
      }
      const part = key.slice(5);
      if (!/^[a-z][a-z0-9-]*$/.test(part) || !isBlock(value)) {
        throw new Error(`[prism] Invalid part "${key}" in ${where}.`);
      }
      const selector = `[data-part="${part}"]`;
      const segment: Segment = { kind: "part", css: ` ${selector}`, tailwind: `[&_[data-part=${part}]]:`, label: key };
      flatten(value as Declarations, { ...at, chain: [...chain, segment] }, ctx, out);
    } else if (key.startsWith("slot:")) {
      if (!scopesSlots(slot, chain)) {
        throw new Error(
          `[prism] "${key}" in ${where}: slot keys are only allowed at the top level of a variant, or of a state block on the root.`,
        );
      }
      const target = key.slice(5);
      if (!ctx.slots.includes(target) || target === ROOT_SLOT || !isBlock(value)) {
        throw new Error(`[prism] "${key}" in ${where} is not a declared slot.`);
      }
      flatten(value as Declarations, { ...at, slot: target, chain: [], scope: chain }, ctx, out);
    } else {
      if (!PROPERTY_KEY.test(key)) {
        throw new Error(
          `[prism] "${key}" in ${where} isn't a property, state, part or slot this version understands. ` +
            `Update @defied/prism-cli, or use a recipe written for this version.`,
        );
      }
      if (typeof value !== "string" && !STRUCTURED_PROPERTIES.has(key)) {
        throw new Error(`[prism] "${key}" in ${where} must be a string value.`);
      }
      // Structured values (ADR-0001 D2) compile to their format-1 string
      const css = typeof value === "string" ? value : serializeStructured(key, value);
      const single = /^\{([a-z0-9-]+\.[a-z0-9-]+)\}$/i.exec(css.trim());
      out.push({
        slot,
        origin,
        scope,
        chain,
        property: kebab(key),
        value: resolveTokenRefs(css, (path) => ctx.tokens.add(path)),
        ...(single ? { token: single[1] as TokenPath } : {}),
        key,
        raw: value,
        web: inWeb,
      });
    }
  }

  // Web targets merge each web block into its enclosing block; on the same
  // element+state, the web value replaces the portable one (ADR-0001 D5)
  for (const block of webBlocks) {
    const webRules: Rule[] = [];
    flatten(block, { ...at, inWeb: true }, ctx, webRules);
    for (const rule of webRules) {
      const replaced = ctx.keepWeb ? -1 : out.findIndex((existing) => sameTarget(existing, rule));
      if (replaced !== -1) out.splice(replaced, 1);
      out.push(rule);
    }
  }
}

export interface FlattenedRecipe {
  slots: string[];
  rules: Rule[];
  tokens: TokenPath[];
}

/**
 * Validates and flattens a recipe. Throws when two sources could set the
 * same property on the same element+state, because Tailwind would then
 * resolve the conflict by stylesheet order rather than intent.
 */
/** Every block a recipe nests is a plain object (recipes may come from JSON). */
/**
 * The highest recipe format this reader compiles. A recipe's `format` is the
 * minimum reader version it needs: a newer one is refused with "update", not
 * compiled without the constructs this reader doesn't know (compound variants
 * are format 3).
 */
export const MAX_RECIPE_FORMAT = 2;

/**
 * The top-level keys this reader understands: the second guard, after the
 * format check. Anything else is refused rather than dropped: a reader that
 * ignores it would install a component missing those styles.
 */
export const RECIPE_KEYS: ReadonlySet<string> = new Set(["name", "format", "base", "slots", "variants", "defaultVariants"]);

/**
 * Refuses a recipe whose `format` this reader can't compile: one newer than
 * MAX_RECIPE_FORMAT ("update"), or one that isn't a positive integer. Runs
 * before every other check, so a newer recipe gets the update message rather
 * than an error about a construct it introduced.
 */
export function assertRecipeFormat(recipe: Recipe): void {
  const format = (recipe as { format?: unknown }).format;
  const name = JSON.stringify(recipe.name);
  if (format === undefined) return;
  if (typeof format !== "number" || !Number.isInteger(format) || format < 1) {
    throw new Error(
      `[prism] Recipe ${name} has a malformed format ${JSON.stringify(format)}: expected a whole number from 1 up, or none (format 1).`,
    );
  }
  if (format > MAX_RECIPE_FORMAT) {
    throw new Error(
      `[prism] Recipe ${name} is format ${format}, but this version reads recipe formats 1 to ${MAX_RECIPE_FORMAT}. ` +
        `Update @defied/prism-cli to install it.`,
    );
  }
}

/** A property key: camelCase (Webkit… allowed) or a custom property. Other keys are constructs this reader doesn't know. */
const PROPERTY_KEY = /^(--[a-zA-Z0-9_-]+|[a-zA-Z][a-zA-Z0-9]*)$/;

function assertShape(recipe: Recipe) {
  const fail = (where: string) => {
    throw new Error(`[prism] ${where} in recipe "${recipe.name}" must be an object.`);
  };
  const unknown = Object.keys(recipe).filter((key) => !RECIPE_KEYS.has(key));
  if (unknown.length) {
    throw new Error(
      `[prism] Recipe "${recipe.name}" has ${unknown.map((k) => `"${k}"`).join(", ")}, which this version doesn't understand. ` +
        `Known: ${[...RECIPE_KEYS].join(", ")}. Update @defied/prism-cli, or use a recipe written for this version.`,
    );
  }
  if (recipe.defaultVariants !== undefined && !isBlock(recipe.defaultVariants)) fail("defaultVariants");
  if (!isBlock(recipe.base)) fail("base");
  if (recipe.slots !== undefined && !isBlock(recipe.slots)) fail("slots");
  for (const [slot, block] of Object.entries(recipe.slots ?? {})) if (!isBlock(block)) fail(`slots.${slot}`);
  if (recipe.variants !== undefined && !isBlock(recipe.variants)) fail("variants");
  for (const [dimension, values] of Object.entries(recipe.variants ?? {})) {
    if (!isBlock(values)) fail(`variants.${dimension}`);
    for (const [value, block] of Object.entries(values)) if (!isBlock(block)) fail(`variants.${dimension}.${value}`);
  }
}

/** The first format-2 construct in a block (ADR-0001 §1), or null. */
function formatTwoConstruct(declarations: Declarations, inState: boolean): string | null {
  for (const [key, value] of Object.entries(declarations)) {
    if (key === "web") return "a web block";
    if (STRUCTURED_PROPERTIES.has(key) && typeof value !== "string") return `a structured ${key}`;
    if (key.startsWith("slot:") && inState) return `a root -> slot rule (${key})`;
    if ((key.startsWith("_") || key.startsWith("part:") || key.startsWith("slot:")) && isBlock(value)) {
      const found = formatTwoConstruct(value, inState || key.startsWith("_"));
      if (found) return found;
    }
  }
  return null;
}

/** `format` is 2 whenever a format-2 construct is used (its value was checked first). */
function assertFormatTwoDeclared(recipe: Recipe) {
  if (recipe.format === 2) return;
  const blocks = [
    recipe.base,
    ...Object.values(recipe.slots ?? {}),
    ...Object.values(recipe.variants ?? {}).flatMap((values) => Object.values(values)),
  ];
  for (const block of blocks) {
    const found = formatTwoConstruct(block, false);
    if (found) throw new Error(`[prism] Recipe "${recipe.name}" uses ${found}: add "format": 2.`);
  }
}

/** Every rule, in the order the CSS targets emit them. */
function collect(recipe: Recipe, ctx: Context): Rule[] {
  const rules: Rule[] = [];
  const place = (slot: string, origin: string, chain: Segment[]): Place => ({ slot, origin, chain, scope: [], inWeb: false });

  flatten(recipe.base, place(ROOT_SLOT, "base", []), ctx, rules);
  for (const [slot, declarations] of Object.entries(recipe.slots ?? {})) {
    flatten(declarations, place(slot, "base", []), ctx, rules);
  }

  for (const [dimension, values] of Object.entries(recipe.variants ?? {})) {
    if (!CAMEL.test(dimension)) {
      throw new Error(`[prism] Variant dimension "${dimension}" must be camelCase.`);
    }
    for (const [value, declarations] of Object.entries(values)) {
      if (!VARIANT_VALUE.test(value)) {
        throw new Error(`[prism] Variant value "${value}" in ${dimension} must be letters, digits, "-" or "_".`);
      }
      const selector = `[data-${kebab(dimension)}="${value}"]`;
      const tailwind = `data-[${kebab(dimension)}=${tailwindEscape(value)}]:`;
      const segment: Segment = { kind: "variant", css: selector, tailwind, label: selector };
      const origin = `${dimension}.${value}`;
      const rootDeclarations: Declarations = {};
      for (const [key, nested] of Object.entries(declarations)) {
        if (!key.startsWith("slot:")) {
          rootDeclarations[key] = nested;
          continue;
        }
        const slot = key.slice(5);
        if (!ctx.slots.includes(slot) || slot === ROOT_SLOT || !isBlock(nested)) {
          throw new Error(`[prism] "${key}" in ${origin} is not a declared slot.`);
        }
        flatten(nested as Declarations, place(slot, origin, [segment]), ctx, rules);
      }
      flatten(rootDeclarations, place(ROOT_SLOT, origin, [segment]), ctx, rules);
    }
  }
  return rules;
}

/**
 * Native lowering's view of a recipe: every rule in CSS emission order,
 * `web` rules kept and flagged rather than replacing the portable rule they
 * override. Validates exactly as `flattenRecipe` does.
 */
export function flattenRecipeKeepingWeb(recipe: Recipe): FlattenedRecipe {
  const { slots, tokens } = flattenRecipe(recipe);
  return { slots, rules: collect(recipe, { tokens: new Set(), slots, keepWeb: true }), tokens };
}

/**
 * Two root -> slot rules setting one slot property, able to apply together,
 * with equal specificity: vanilla CSS and native take the later one, but
 * Tailwind orders arbitrary variants by their text, so it may pick the other.
 */
function assertScopedTiesOrdered(recipe: Recipe, rules: Rule[]) {
  const scoped = rules.filter((r) => r.scope.length > 0);
  const dimension = (r: Rule) => (r.origin === "base" ? null : r.origin.split(".", 2)[0]);
  const coApply = (a: Rule, b: Rule) => a.origin === b.origin || dimension(a) !== dimension(b) || dimension(a) === null;
  const rank = (r: Rule) => specificity(`.r${r.scope.map((s) => s.css).join("")} .s${r.chain.map((s) => s.css).join("")}`).join(",");
  const where = (r: Rule) => `${r.origin} ${[...r.scope, ...r.chain].map((s) => s.label).join(" > ")}`;
  for (const [i, a] of scoped.entries()) {
    for (const b of scoped.slice(i + 1)) {
      if (a.slot !== b.slot || a.property !== b.property || labels(a.scope) === labels(b.scope)) continue;
      if (labels(a.chain) !== labels(b.chain) || !coApply(a, b) || rank(a) !== rank(b)) continue;
      throw new Error(
        `[prism] Recipe "${recipe.name}": "${a.property}" on slot ${a.slot} is set by root -> slot rules ` +
          `(${where(a)}) and (${where(b)}) of equal specificity. Tailwind can't order them as CSS does; ` +
          `make one condition more specific or set the property in one rule.`,
      );
    }
  }
}

export interface CompileOptions {
  /**
   * Skip the vanilla/Tailwind state-tie check. Only for frozen recipes kept
   * to compare against, such as the pre-migration fixtures the conformance
   * tests render: they hold the very ties a migration fixed. Never for a
   * recipe that ships.
   */
  checkStateTies?: boolean;
}

export function flattenRecipe(recipe: Recipe, options: CompileOptions = {}): FlattenedRecipe {
  assertRecipeFormat(recipe);
  if (!/^[a-z][a-z0-9-]*$/.test(recipe.name)) {
    throw new Error(`[prism] Recipe name "${recipe.name}" must be kebab-case.`);
  }
  assertShape(recipe);
  const slots = [ROOT_SLOT, ...Object.keys(recipe.slots ?? {})];
  for (const slot of slots) {
    if (!CAMEL.test(slot)) throw new Error(`[prism] Slot "${slot}" must be camelCase.`);
  }
  if (recipe.slots && ROOT_SLOT in recipe.slots) {
    throw new Error(`[prism] Use "base" for the root slot, not slots.root.`);
  }

  const tokens = new Set<TokenPath>();
  const rules = collect(recipe, { tokens, slots, keepWeb: false });

  for (const [dimension, value] of Object.entries(recipe.defaultVariants ?? {})) {
    if (!recipe.variants?.[dimension]?.[value]) {
      throw new Error(
        `[prism] defaultVariants.${dimension} = "${value}" is not a declared variant.`,
      );
    }
  }

  const describe = (slot: string, where: string) =>
    [slot === ROOT_SLOT ? "" : `slot ${slot}`, where].filter(Boolean).join(" ");

  // Shorthand + longhand on the same element/state (e.g. border and
  // border-right-color) would also be resolved by Tailwind's class order.
  const bySignature = new Map<string, Set<string>>();
  for (const rule of rules) {
    const where = rule.slot + "|" + [...rule.scope.map((s) => `root${s.label}`), ...rule.chain.map((s) => s.label)].join(">");
    const set = bySignature.get(where) ?? new Set<string>();
    set.add(rule.property);
    bySignature.set(where, set);
  }
  for (const [key, properties] of bySignature) {
    const [slot, where] = key.split("|") as [string, string];
    for (const shorthand of properties) {
      // Custom properties have no shorthands: --a and --a-b are unrelated
      if (shorthand.startsWith("--")) continue;
      const longhand = [...properties].find(
        (p) => p.startsWith(`${shorthand}-`) && !NOT_LONGHANDS.has(p),
      );
      if (longhand) {
        const on = describe(slot, where);
        throw new Error(
          `[prism] Recipe "${recipe.name}": "${shorthand}" and "${longhand}" are both set${on ? ` on ${on}` : ""}. ` +
            `Use longhands only so every CSS target resolves them identically.`,
        );
      }
    }
  }

  // Ownership: one source (base or a single variant dimension) per slot+state+property
  const owners = new Map<string, Set<string>>();
  for (const rule of rules) {
    const signature = [
      rule.slot,
      [
        ...rule.scope.filter((s) => s.kind !== "variant").map((s) => `root${s.label}`),
        ...rule.chain.filter((s) => s.kind !== "variant").map((s) => s.label),
      ].join(">"),
      rule.property,
    ].join("|");
    const dimension = rule.origin === "base" ? "base" : rule.origin.split(".")[0]!;
    const set = owners.get(signature) ?? new Set<string>();
    set.add(dimension);
    owners.set(signature, set);
  }
  for (const [signature, dimensions] of owners) {
    if (dimensions.size > 1) {
      const [slot, where, property] = signature.split("|") as [string, string, string];
      const on = describe(slot, where);
      throw new Error(
        `[prism] Recipe "${recipe.name}": "${property}"${on ? ` (${on})` : ""} is set by ${[...dimensions].join(" and ")}. ` +
          `Each property may be owned by one source so every CSS target resolves it identically.`,
      );
    }
  }

  assertScopedTiesOrdered(recipe, rules);
  if (options.checkStateTies !== false) {
    assertStateTiesOrdered(recipe, rules, (rule) => tailwindPrefix(rule, recipe.name));
  }

  // Last, so a malformed block reports its own error first
  assertFormatTwoDeclared(recipe);

  return { slots, rules, tokens: [...tokens].sort() };
}

export type CssTarget = "modules" | "vanilla";

/**
 * The class name each slot gets in a CSS target: `root` / `content` for
 * CSS Modules, `prism-dialog` / `prism-dialog-content` for vanilla CSS.
 */
export function slotClassName(recipe: Recipe, slot: string, target: CssTarget): string {
  if (target === "modules") return slot;
  return slot === ROOT_SLOT ? `prism-${recipe.name}` : `prism-${recipe.name}-${kebab(slot)}`;
}

export interface CssCompileResult {
  css: string;
  /** slot -> class name */
  classNames: Record<string, string>;
  tokens: TokenPath[];
}

/** Properties whose values name @keyframes (defined globally in tokens.css). */
const KEYFRAME_PROPERTIES = new Set(["animation", "animation-name"]);

/**
 * One recipe declaration as CSS. CSS Modules tooling (postcss-modules in
 * Vite/webpack, lightningcss in Turbopack) renames keyframe names in
 * `animation` to hashed local ones that have no keyframes, so in that target
 * the value travels through a custom property, which both leave alone
 * (its name must not end in "animation": postcss-modules localizes those).
 */
function declare(property: string, value: string, target: CssTarget): string[] {
  if (target !== "modules" || !KEYFRAME_PROPERTIES.has(property)) return [`${property}: ${value};`];
  return [`--prism-${property}-value: ${value};`, `${property}: var(--prism-${property}-value);`];
}

/** Plain CSS for CSS Modules or vanilla CSS; variants select on `data-*` attributes. */
export function compileRecipeCss(
  recipe: Recipe,
  target: CssTarget = "vanilla",
  options: CompileOptions = {},
): CssCompileResult {
  const { slots, rules, tokens } = flattenRecipe(recipe, options);
  const classNames = Object.fromEntries(
    slots.map((slot) => [slot, slotClassName(recipe, slot, target)]),
  );

  // Group declarations by selector, preserving first-seen order
  const blocks = new Map<string, string[]>();
  for (const rule of rules) {
    const own = `.${classNames[rule.slot]}` + rule.chain.map((s) => s.css).join("");
    // Root -> slot rules (D3.2) reach down to the next instance of the
    // component, so an outer instance's state never styles a nested one's
    // slots. The scoping root is matched by a zero-weight `:where(:scope)`
    // with the root's condition repeated on it, so the rule weighs what
    // `.root:is(…) .slot` does. Not `&`: lightningcss lowers it to `:scope`
    // (0,1,0) for older targets (Vite's default minify), changing the cascade.
    // A slot must not sit inside a nested instance's root: the boundary cuts it off.
    const root = `.${classNames[ROOT_SLOT]}`;
    const condition = `${root}${rule.scope.map((s) => s.css).join("")}`;
    const selector = rule.scope.length ? `@scope (${condition}) to (${root}) {\n  :where(:scope)${condition} ${own}` : own;
    const list = blocks.get(selector) ?? [];
    list.push(...declare(rule.property, rule.value, target));
    blocks.set(selector, list);
  }

  const css = [...blocks]
    .map(([selector, declarations]) =>
      selector.startsWith("@scope")
        ? `${selector} {\n    ${declarations.join("\n    ")}\n  }\n}`
        : `${selector} {\n  ${declarations.join("\n  ")}\n}`,
    )
    .join("\n\n");

  return {
    css: `/* Generated by Defied Prism from the "${recipe.name}" recipe. Yours to edit, but prism sync overwrites it. */\n${css}\n`,
    classNames,
    tokens,
  };
}

export interface TailwindCompileResult {
  slots: Record<string, SlotClasses>;
  tokens: TokenPath[];
}

/** Escape a CSS value for a Tailwind arbitrary property: spaces become "_". */
const escapeArbitrary = (value: string) =>
  value.replace(/_/g, "\\_").replace(/\s+/g, "_");

/**
 * The Tailwind condition for a root -> slot rule (D3.2): an arbitrary
 * variant spelling out the vanilla selector, `[.prism-switch:is(…)_&…]:`, so
 * it has the vanilla specificity and wins against the slot's own rules as
 * vanilla CSS does. The root carries the plain `prism-<name>` class as the
 * anchor. Vanilla CSS stops at a nested instance with @scope, which a class
 * can't express; `:not(:where(…))` (no added specificity) leaves out slots
 * under a nested instance that doesn't match, and differs from @scope only
 * for three alternating levels (matching > not matching > matching).
 */
function scopePrefix(scope: Segment[], name: string): string {
  if (!scope.length) return "";
  const root = `.prism-${name}`;
  // Class names can't hold double quotes or spaces: [a="b"] -> [a='b'], " " -> "_"
  const condition = tailwindEscape(scope.map((s) => s.css).join(""))
    .replace(/"/g, "'")
    .replace(/\s+/g, "_");
  return `[${root}${condition}_&:not(:where(${root}${condition}_${root}:not(${condition})_&))]:`;
}

/** Every Tailwind variant of a rule's class: the root -> slot scope, then the chain. */
export function tailwindPrefix(rule: Rule, name: string): string {
  return scopePrefix(rule.scope, name) + rule.chain.map((s) => s.tailwind).join("");
}

/**
 * Tailwind classes. Declarations become real utilities where one exists
 * (`bg-primary`, `px-4`, `flex`), so the output reads like hand-written
 * Tailwind and `className` overrides merge with it; anything else stays an
 * arbitrary property. Variants are returned as lookup tables per slot.
 */
export function compileRecipeTailwind(recipe: Recipe, options: CompileOptions = {}): TailwindCompileResult {
  const { slots, rules, tokens } = flattenRecipe(recipe, options);

  const toClass = (rule: Rule) => {
    const utility = tailwindUtility(rule.property, rule.value, rule.token);
    return tailwindPrefix(rule, recipe.name) + (utility ?? `[${rule.property}:${escapeArbitrary(rule.value)}]`);
  };

  const out: Record<string, { base: string[]; variants: Record<string, Record<string, string[]>> }> =
    Object.fromEntries(slots.map((slot) => [slot, { base: [], variants: {} }]));

  // Root -> slot rules select the root by its plain class (D3.2)
  if (rules.some((rule) => rule.scope.length > 0)) out[ROOT_SLOT]!.base.push(`prism-${recipe.name}`);

  for (const rule of rules) {
    const slot = out[rule.slot]!;
    if (rule.origin === "base") {
      slot.base.push(toClass(rule));
    } else {
      const [dimension, value] = rule.origin.split(".", 2) as [string, string];
      ((slot.variants[dimension] ??= {})[value] ??= []).push(toClass(rule));
    }
  }

  return {
    slots: Object.fromEntries(
      Object.entries(out).map(([slot, { base, variants }]) => [
        slot,
        {
          base: base.join(" "),
          variants: Object.fromEntries(
            Object.entries(variants).map(([dimension, values]) => [
              dimension,
              Object.fromEntries(
                Object.entries(values).map(([value, classes]) => [value, classes.join(" ")]),
              ),
            ]),
          ),
        },
      ]),
    ),
    tokens,
  };
}
