import type { Recipe } from "@defied/prism-style-engine";
import { buildTokensNative } from "@defied/prism-tokens";
import { afterAll, beforeAll, describe, expect, it } from "vitest";

import {
  before,
  type Combination,
  CONTAINER_WIDTH,
  combinations,
  label,
  type Part,
  recipe,
  SELECTORS,
  type Styling,
  snapshot,
  tailwind,
  vanilla,
} from "./button-fixture";
import { closeBrowser, type Measured, measure, openBrowser } from "./harness";

/**
 * ADR-0001 D8 gate 2, V2: the format-2 Button recipe renders like the format-1
 * recipe it replaced, in Chromium, for every variant in every interaction
 * state (hover and press through the real mouse, focus-visible through Tab),
 * every size inline and full width, loading with its spinner, both themes and
 * reduced motion. Every standard computed property of the button, its icon
 * and its spinner must match, with one documented exception:
 *
 * format 1 transitioned box-shadow too, but Button never sets a box-shadow,
 * so that fourth transition animated nothing; format 2 drops it. The
 * transition-* lists must equal format 1's minus exactly that entry.
 *
 * Old and new share the compiler, the markup and the harness, so canaries
 * check, on their own, that each combination really reached the page.
 */
beforeAll(openBrowser, 60_000);
afterAll(closeBrowser, 60_000);

const selectors = (c: Combination) =>
  Object.fromEntries(Object.entries(SELECTORS).filter(([part]) => part !== "spinner" || c.loading)) as Record<Part, string>;
const render = (styling: Styling, c: Combination) => measure(styling.css, snapshot(styling, c), selectors(c), "all");

/** Top-level entries of a comma-separated list (commas inside cubic-bezier() stay) */
const entries = (list: string) => list.split(/,\s*(?![^()]*\))/);

const TRANSITION_LISTS = ["transition-property", "transition-duration", "transition-timing-function", "transition-delay", "transition-behavior"];

/** Format 1's root transition lists, as format 2 must have them: the box-shadow entry removed */
function withoutBoxShadow(old: Record<string, string>): Record<string, string> {
  const properties = entries(old["transition-property"]!);
  const index = properties.indexOf("box-shadow");
  if (index === -1) return old;
  const out = { ...old };
  for (const p of TRANSITION_LISTS) out[p] = entries(old[p]!).filter((_, i) => i !== index).join(", ");
  return out;
}

const differences = (a: Record<string, string>, b: Record<string, string>) =>
  [...new Set([...Object.keys(a), ...Object.keys(b)])].filter((p) => a[p] !== b[p]);

/** The state twin without the pointer: what hover and press are measured against */
const restingKey = (c: Combination) => label({ ...c, pointer: undefined });

function canaries(m: Measured, c: Combination, resting: Map<string, Measured>): string[] {
  const failed: string[] = [];
  const check = (ok: boolean, what: string) => ok || failed.push(`${label(c)}: ${what}`);
  const root = m.root!;
  check((root.opacity === "1") !== c.disabled, `disabled → opacity ${root.opacity}`);
  check((root["outline-style"] === "solid") === c.focusVisible, `focus-visible → outline ${root["outline-style"]}`);
  check(entries(root["transition-duration"]!).every((d) => d === "0s") === c.reducedMotion, `reduced motion → ${root["transition-duration"]}`);
  check(!c.fullWidth || root.width === `${CONTAINER_WIDTH}px`, `full width → ${root.width}`);
  if (c.loading) {
    check(m.spinner!["animation-name"] === "prism-spin", `spinner animation ${m.spinner!["animation-name"]}`);
    check(m.spinner!.animationKeyframes!.includes("transform rotate(360deg)"), `spinner frames ${m.spinner!.animationKeyframes}`);
  }
  if (c.pointer) {
    const rest = resting.get(restingKey(c))?.root;
    if (!rest) throw new Error(`no resting twin for ${label(c)}`);
    // The link variant hovers its text color (a pressed link is still hovered);
    // a disabled or loading button doesn't react at all
    const property = c.variant === "link" ? "color" : "background-color";
    const reacts = !c.disabled && !c.loading;
    check((root[property] !== rest[property]) === reacts, `${c.pointer} → ${property} ${rest[property]} -> ${root[property]}`);
  }
  return failed;
}

describe.each([
  ["vanilla", vanilla],
  ["tailwind", tailwind],
] as const)("button, %s: computed styles in Chromium", (_target, build) => {
  it("match the pre-migration recipe in every combination", { timeout: 300_000 }, async () => {
    const [now, then] = [await build(recipe), await build(before)];
    const mismatches: string[] = [];
    const failedCanaries: string[] = [];
    const measured = new Map<string, Measured>();
    let droppedBoxShadow = 0;
    // Resting states first, so hover and press have their twin to compare against
    const ordered = [...combinations].sort((a, b) => Number(Boolean(a.pointer)) - Number(Boolean(b.pointer)));
    for (const c of ordered) {
      const [a, b] = [await render(now, c), await render(then, c)];
      for (const part of Object.keys(a)) {
        const old = part === "root" ? withoutBoxShadow(b[part]!) : b[part]!;
        if (old !== b[part]) droppedBoxShadow++;
        for (const p of differences(a[part]!, old)) mismatches.push(`${label(c)} ${part}.${p}: ${a[part]![p]} vs ${old[p]}`);
      }
      failedCanaries.push(...canaries(a, c, measured));
      measured.set(label(c), a);
      expect(Object.keys(a.root!).length, "computed property count").toBeGreaterThan(200);
    }
    expect(mismatches).toEqual([]);
    expect(failedCanaries).toEqual([]);
    // The exception applied everywhere it should: format 1 carried box-shadow in every combination
    expect(droppedBoxShadow).toBe(combinations.length);
    // The theme reached the page: each light combination differs from its dark
    // twin somewhere, except where every color it uses is the same in both themes
    const { light, dark } = buildTokensNative().themes;
    const primaryInvariant = ["primary", "primary-fg", "primary-hover", "primary-active"].every((k) => (light as Record<string, string>)[k] === (dark as Record<string, string>)[k]);
    const themed = (m: Measured) => ["background-color", "color", "border-top-color"].map((p) => m.root![p]).join(" ");
    const sameInBothThemes = [...measured]
      .filter(([key]) => key.startsWith("light "))
      .filter(([key, m]) => {
        const dark = measured.get(key.replace(/^light /, "dark "));
        return dark && themed(dark) === themed(m);
      })
      .map(([key]) => key);
    expect(sameInBothThemes).toEqual(
      primaryInvariant
        ? [...measured.keys()].filter((key) => key.startsWith("light primary ") && measured.has(key.replace(/^light /, "dark ")))
        : [],
    );
  });

  it("the comparison catches a changed recipe", async () => {
    const spinner = (recipe.base as Record<string, Record<string, unknown>>)["part:spinner"]!;
    const changed = { ...recipe, base: { ...recipe.base, "part:spinner": { ...spinner, borderRightColor: "currentColor" } } } as Recipe;
    const c = combinations.find((x) => x.loading && !x.pointer)!;
    const [a, b] = [await render(await build(changed), c), await render(await build(before), c)];
    // Chromium reports the physical side and its logical alias
    expect(differences(a.spinner!, b.spinner!).sort()).toEqual(["border-inline-end-color", "border-right-color"]);
  });
});
