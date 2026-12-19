import { flattenRecipe, isBlock, RESERVED_PLATFORM_KEYS } from "./compile";
import { NOT_PORTABLE_BECAUSE, PORTABLE_PROPERTIES } from "./portable-properties";
import { type Declared, relationIssues } from "./portable-relations";
import { classifyStructured, classifyValue } from "./portable-values";
import { RECIPE_STATES, type Declarations, type Recipe } from "./types";

/**
 * Computed portability (ADR-0001 D5, Contracts §5). Every declaration
 * outside a `web` block is either portable or undecided, with a reason; a
 * component is native-ready iff nothing is undecided. Never hand-edited:
 * build-registry derives it into the manifest.
 */
export interface UndecidedDeclaration {
  slot: string;
  /** "base" or "<dimension>.<value>" */
  origin: string;
  /** States, parts and slots leading to the declaration, e.g. "_checked > slot:track" */
  path: string;
  property: string;
  reason: string;
}

export interface Portability {
  /**
   * blocked: something is undecided. unverified: every declaration and
   * combination is portable, but no web vs native parity test has passed yet.
   * ready: portable and parity-tested (ADR-0001 phase 1).
   */
  native: "ready" | "unverified" | "blocked";
  undecided: UndecidedDeclaration[];
  /**
   * slot -> what native renders without: the properties inside `web`, each
   * prefixed by its state path and, outside base, by "<dimension>.<value>: ".
   */
  webOnly: Record<string, string[]>;
}

/** States whose meaning has no native source (D3). */
const WEB_ONLY_STATES = new Set(["_even", "_focusWithin", "_rtl"]);

const ROOT = "root";

interface Walk {
  slot: string;
  origin: string;
  path: string[];
  /** Inside `_placeholder`: native styles only its color (placeholderTextColor). */
  placeholder?: boolean;
}

function block(value: unknown, at: Walk, key: string): Declarations {
  if (!isBlock(value)) {
    const where = [at.origin, ...at.path, key].join(" > ");
    throw new Error(`[prism] ${where} must be an object.`);
  }
  return value;
}

function checkKey(key: string, at: Walk) {
  if (RESERVED_PLATFORM_KEYS.has(key)) {
    throw new Error(`[prism] "${key}" in ${at.origin} is reserved for a future platform block; use "web".`);
  }
  if (key.startsWith("_") && !Object.hasOwn(RECIPE_STATES, key)) {
    throw new Error(
      `[prism] Unknown state "${key}" in ${at.origin}. Update @defied/prism-cli, or use a recipe written for this version.`,
    );
  }
}

class Classifier {
  readonly undecided: UndecidedDeclaration[] = [];
  /** Every declaration outside `web`, for the recipe-level checks */
  private readonly declared: Declared[] = [];
  private readonly webOnly = new Map<string, Set<string>>();

  visit(declarations: Declarations, at: Walk): void {
    for (const [key, value] of Object.entries(declarations)) {
      checkKey(key, at);
      if (key === "web") {
        this.collectWebOnly(block(value, at, key), at);
      } else if (key.startsWith("_") || key.startsWith("part:") || key.startsWith("slot:")) {
        this.visitNested(key, block(value, at, key), at);
      } else {
        const reason =
          at.placeholder && key !== "color"
            ? "only color is portable in _placeholder"
            : classifyDeclaration(key, value);
        if (reason) this.undecided.push(entry(at, key, reason, at.path));
        this.declared.push({ slot: at.slot, origin: at.origin, path: at.path, property: key, value, seq: this.declared.length, portable: !reason });
      }
    }
  }

  private visitNested(key: string, nested: Declarations, at: Walk) {
    const next: Walk = {
      ...at,
      slot: key.startsWith("slot:") ? key.slice(5) : at.slot,
      path: [...at.path, key],
      placeholder: at.placeholder || key === "_placeholder",
    };
    if (WEB_ONLY_STATES.has(key)) {
      // Native never enters the state: report it once, but still list its
      // `web` content so webOnly stays complete.
      this.undecided.push(entry(at, key, "web-only state", next.path));
      this.collectWebIn(nested, next);
      return;
    }
    this.visit(nested, next);
  }

  /** `web` blocks anywhere under a web-only state. */
  private collectWebIn(declarations: Declarations, at: Walk) {
    for (const [key, value] of Object.entries(declarations)) {
      checkKey(key, at);
      if (key === "web") this.collectWebOnly(block(value, at, key), at);
      else if (isBlock(value)) {
        const slot = key.startsWith("slot:") ? key.slice(5) : at.slot;
        this.collectWebIn(value, { ...at, slot, path: [...at.path, key] });
      }
    }
  }

  private collectWebOnly(declarations: Declarations, at: Walk) {
    for (const [key, value] of Object.entries(declarations)) {
      checkKey(key, at);
      if (key === "web") throw new Error(`[prism] "web" blocks can't be nested (${at.origin}).`);
      if (key.startsWith("_") || key.startsWith("part:") || key.startsWith("slot:")) {
        const slot = key.startsWith("slot:") ? key.slice(5) : at.slot;
        this.collectWebOnly(block(value, at, key), { ...at, slot, path: [...at.path, key] });
        continue;
      }
      const prefix = at.origin === "base" ? "" : `${at.origin}: `;
      const list = this.webOnly.get(at.slot) ?? new Set<string>();
      list.add(prefix + [...at.path, key].join(" > "));
      this.webOnly.set(at.slot, list);
    }
  }

  result(parity: boolean): Portability {
    for (const { declaration: d, reason } of relationIssues(this.declared)) {
      this.undecided.push(entry(d, d.property, reason, d.path));
    }
    const native = this.undecided.length ? "blocked" : parity ? "ready" : "unverified";
    const webOnly = Object.fromEntries([...this.webOnly].map(([slot, list]) => [slot, [...list]]));
    return { native, undecided: this.undecided, webOnly };
  }
}

export interface ClassifyOptions {
  /** A web vs native parity test passed for this component (phase 1). */
  parity?: boolean;
}

export function classifyRecipe(recipe: Recipe, { parity = false }: ClassifyOptions = {}): Portability {
  // Structure first (slots, parts, states, tokens, structured shapes): only a
  // recipe that compiles can be classified.
  flattenRecipe(recipe);
  const classifier = new Classifier();
  const base: Walk = { slot: ROOT, origin: "base", path: [] };
  classifier.visit(block(recipe.base, base, "base"), base);
  for (const [slot, declarations] of Object.entries(recipe.slots ?? {})) {
    classifier.visit(block(declarations, base, `slots.${slot}`), { ...base, slot });
  }
  for (const [dimension, values] of Object.entries(recipe.variants ?? {})) {
    for (const [value, declarations] of Object.entries(block(values, base, `variants.${dimension}`))) {
      const at: Walk = { slot: ROOT, origin: `${dimension}.${value}`, path: [] };
      // Visited in CSS source order: compile emits a variant's slot rules before its root rules
      const entries = Object.entries(block(declarations, at, ""));
      const slotsFirst = [...entries.filter(([k]) => k.startsWith("slot:")), ...entries.filter(([k]) => !k.startsWith("slot:"))];
      classifier.visit(Object.fromEntries(slotsFirst), at);
    }
  }
  return classifier.result(parity);
}

function entry(at: Pick<Walk, "slot" | "origin">, property: string, reason: string, path: string[]): UndecidedDeclaration {
  return { slot: at.slot, origin: at.origin, path: path.join(" > "), property, reason };
}

/**
 * Why a single declaration (outside `web`) isn't portable, or null if it is.
 * Mirrors D1: the property must be in PORTABLE_PROPERTIES and its value must
 * fit the property's rules without CSS-only functions or units.
 */
export function classifyDeclaration(property: string, value: unknown): string | null {
  if (property.startsWith("--")) return "custom property";
  if (!Object.hasOwn(PORTABLE_PROPERTIES, property)) {
    return Object.hasOwn(NOT_PORTABLE_BECAUSE, property)
      ? NOT_PORTABLE_BECAUSE[property]!
      : "web-only property";
  }
  const spec = PORTABLE_PROPERTIES[property]!;
  if (spec.kind === "structured") return classifyStructured(property, value);
  if (typeof value !== "string") return "expected a string value";
  return classifyValue(property, value.trim(), spec);
}
