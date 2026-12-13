/**
 * Pins the state-tie guard's model of Tailwind v4 utility order
 * (style-engine/src/recipe/state-ties.ts) to a real Tailwind build: every
 * class the shipped recipes emit, and probe classes for every recipe state,
 * every pair of states and the variant / part / scope prefixes, so each
 * ROOT_ORDER entry is checked whether or not a recipe uses it today.
 *
 * Vanilla CSS resolves an equal-specificity tie by stylesheet order; Tailwind
 * emits utilities sorted by their variants, whatever the class order. The
 * guard predicts Tailwind's winner statically from ROOT_ORDER, Tailwind 4.3's
 * variant registration order copied by hand. A Tailwind upgrade that
 * registers or sorts variants differently would make those predictions wrong
 * while every style-engine test still passed; this test fails instead. When
 * it does, re-derive ROOT_ORDER from the installed Tailwind
 * (`variants.get(root).order`) and teach the model any new variant kind.
 */
import { existsSync, readdirSync } from "node:fs";
import { join } from "node:path";
import {
  type CompileOptions,
  compileRecipeTailwind,
  findStateTies,
  flattenRecipe,
  RECIPE_STATES,
  type Recipe,
  type Rule,
  tailwindLater,
  tailwindPrefix,
  tailwindVariants,
  variantKind,
} from "@defied/prism-style-engine";
import { buildTailwindCss } from "@defied/prism-tokens";
import { compile } from "@tailwindcss/node";
import { describe, expect, it } from "vitest";

import { shipped } from "./specs/load";

type Later = (a: string[], b: string[]) => "a" | "b" | null;
type Mapped = { rule: Rule; cls: string };

const COMPONENTS = join(import.meta.dirname, "../../core/components");
const split = (classes: string) => classes.split(/\s+/).filter(Boolean);

/** Each rule of a recipe with the Tailwind class compileRecipeTailwind emits for it. */
function classesOf(recipe: Recipe, options: CompileOptions = {}): Mapped[] {
  const { rules } = flattenRecipe(recipe, options);
  const queues = new Map<string, string[]>();
  for (const [slot, classes] of Object.entries(compileRecipeTailwind(recipe, options).slots)) {
    queues.set(`${slot}|base`, split(classes.base).filter((c) => c !== `prism-${recipe.name}`));
    for (const [dimension, values] of Object.entries(classes.variants)) {
      for (const [value, list] of Object.entries(values)) queues.set(`${slot}|${dimension}.${value}`, split(list));
    }
  }
  const taken = new Map<string, number>();
  return rules.map((rule) => {
    const key = `${rule.slot}|${rule.origin}`;
    const index = taken.get(key) ?? 0;
    taken.set(key, index + 1);
    return { rule, cls: queues.get(key)?.[index] ?? "" };
  });
}

async function buildCss(classes: string[]): Promise<string> {
  const compiler = await compile(`@import "tailwindcss";\n${buildTailwindCss()}`, {
    base: import.meta.dirname,
    onDependency() {},
  });
  return compiler.build(classes);
}

/** Offset of a class's selector in the built CSS, -1 when absent. */
function position(css: string, cls: string): number {
  const needle = `.${cls.replace(/[^a-zA-Z0-9_-]/g, (c) => `\\${c}`)}`;
  for (let i = css.indexOf(needle); i >= 0; i = css.indexOf(needle, i + 1)) {
    if (!/[a-zA-Z0-9_\\-]/.test(css[i + needle.length] ?? "")) return i;
  }
  return -1;
}

/** One class per distinct variant set (classes without variants left out). */
const representativesOf = (classes: string[]) => [
  ...new Map(
    classes.filter((c) => tailwindVariants(c).length).map((c) => [[...tailwindVariants(c)].sort().join("|"), c]),
  ).values(),
];

const pairsOf = (n: number) => (n * (n - 1)) / 2;

/** Compares an ordering model with the built CSS on every pair of classes; lists the unprovable pairs. */
function tally(classes: string[], css: string, later: Later) {
  let agree = 0;
  let wrong = 0;
  const unprovable: string[] = [];
  for (const [i, a] of classes.entries()) {
    for (const b of classes.slice(i + 1)) {
      const model = later(tailwindVariants(a), tailwindVariants(b));
      const real = position(css, a) > position(css, b) ? "a" : "b";
      if (model === null) unprovable.push(`${a} | ${b}`);
      else if (model === real) agree++;
      else wrong++;
    }
  }
  return { agree, wrong, unprovable };
}

const recipes = readdirSync(COMPONENTS)
  .filter((name) => existsSync(join(COMPONENTS, name, "recipe.json")))
  .map((name) => shipped(name));
const mapped = recipes.map((recipe) => ({ recipe, rules: classesOf(recipe) }));
const classes = [...new Set(mapped.flatMap((m) => m.rules.map((r) => r.cls)))];
const css = await buildCss(classes);
const representatives = representativesOf(classes);

describe("Tailwind order model vs a real Tailwind build", () => {
  it("maps every rule to a class with its variants, and every class is in the build", () => {
    expect(recipes.length).toBeGreaterThan(40);
    const mismatched = mapped.flatMap(({ recipe, rules }) =>
      rules.filter(({ rule, cls }) => !cls || !cls.startsWith(tailwindPrefix(rule, recipe.name))),
    );
    expect(mismatched).toEqual([]);
    expect(classes.filter((c) => position(css, c) < 0)).toEqual([]);
  });

  it("models every variant the recipes use", () => {
    const unknown = new Set(classes.flatMap(tailwindVariants).filter((v) => variantKind(v) === "unknown"));
    expect([...unknown]).toEqual([]);
  });

  it("predicts the real order of every pair of variant sets", () => {
    expect(representatives.length).toBeGreaterThan(150);
    const pairs = pairsOf(representatives.length);
    expect(tally(representatives, css, tailwindLater)).toEqual({ agree: pairs, wrong: 0, unprovable: [] });
  });

  it("negative control: a reversed model is caught on every pair", () => {
    const reversed: Later = (a, b) => {
      const model = tailwindLater(a, b);
      return model === null ? null : model === "a" ? "b" : "a";
    };
    const pairs = pairsOf(representatives.length);
    expect(tally(representatives, css, reversed)).toEqual({ agree: 0, wrong: pairs, unprovable: [] });
  });

  it("finds no state tie in any shipped recipe", () => {
    const ties = mapped.flatMap(({ recipe, rules }) =>
      findStateTies(
        recipe,
        rules.map((r) => r.rule),
        (rule) => tailwindPrefix(rule, recipe.name),
      ).map((t) => `${recipe.name}: ${t.message}`),
    );
    expect(ties).toEqual([]);
  });

  it("negative control: a real tie's predicted Tailwind winner is the built winner, not vanilla's", async () => {
    const recipe: Recipe = {
      name: "tie",
      base: { background: "white", _current: { background: "red" }, _hoverAny: { background: "blue" } },
    };
    expect(() => flattenRecipe(recipe)).toThrow(/Tailwind picks/);
    const rules = classesOf(recipe, { checkStateTies: false });
    const ties = findStateTies(
      recipe,
      rules.map((r) => r.rule),
      (rule) => tailwindPrefix(rule, recipe.name),
    );
    expect(ties).toHaveLength(1);
    const tie = ties[0]!;
    const built = await buildCss(rules.map((r) => r.cls));
    const [first, second] = tie.rules.map((rule) => position(built, rules.find((r) => r.rule === rule)!.cls));
    expect(first).toBeGreaterThanOrEqual(0);
    expect(second).toBeGreaterThanOrEqual(0);
    const winner = first! > second! ? tie.rules[0] : tie.rules[1];
    expect(tie.tailwind).toBe(winner);
    expect(tie.vanilla).not.toBe(winner);
  });

  it("predicts the real order of every state, state pair and variant/part/scope prefix", async () => {
    // The non-state prefixes, as the compiler writes them for a probe recipe
    const probe: Recipe = {
      name: "probe",
      format: 2,
      base: { "part:icon": { color: "red" }, _checked: { "slot:track": { color: "red" } } },
      slots: { track: { color: "blue" } },
      variants: { size: { sm: { width: "1px" } }, tone: { a: { height: "1px" } } },
    };
    const extras = [
      ...new Set(flattenRecipe(probe).rules.map((rule) => tailwindPrefix(rule, probe.name))),
      "aria-[current=page]:",
    ].filter(Boolean);
    expect(extras).toHaveLength(5);
    const singles = [...Object.values(RECIPE_STATES).map((s) => s.tailwind), ...extras];
    const prefixes = [...singles, ...singles.flatMap((a) => singles.filter((b) => b !== a).map((b) => a + b))];
    const probes = prefixes.map((prefix) => `${prefix}text-[red]`);
    const built = await buildCss(probes);
    expect(probes.filter((c) => position(built, c) < 0)).toEqual([]);
    const sets = representativesOf(probes);
    expect(sets.length).toBeGreaterThan(550);
    // The same variants with repeats (_hover inside _hoverAny and vice versa): no variant tells them apart
    const unprovable = [
      "enabled:not-aria-disabled:hover:text-[red] | not-aria-disabled:hover:enabled:not-aria-disabled:hover:text-[red]",
      "enabled:not-aria-disabled:active:enabled:not-aria-disabled:hover:text-[red] | not-aria-disabled:hover:enabled:not-aria-disabled:active:text-[red]",
    ];
    expect(tally(sets, built, tailwindLater)).toEqual({
      agree: pairsOf(sets.length) - unprovable.length,
      wrong: 0,
      unprovable,
    });
  });
});
