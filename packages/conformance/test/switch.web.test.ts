import type { Recipe } from "@defied/prism-style-engine";
import { afterAll, beforeAll, describe, expect, it } from "vitest";

import { closeBrowser, type Measured, measure, openBrowser } from "./harness";
import { before, type Combination, combinations, label, recipe, SELECTORS, type Styling, snapshot, tailwind, vanilla } from "./switch-fixture";

/**
 * ADR-0001 D8 gate 1, V2: the format-2 Switch recipe renders exactly like the
 * format-1 recipe it replaced, in a real browser, across {light, dark} x
 * {sm, md} x {off, on} x {enabled, disabled} x focus-visible x reduced motion.
 * Both recipes are compiled by today's compiler and rendered in the same
 * page; every standard computed property and every element's box must match.
 * Vanilla CSS and Tailwind (with its preflight, as apps ship it) are each
 * compared; CSS Modules is the vanilla stylesheet with renamed classes.
 *
 * Old and new share the compiler, the markup and the harness, so a fault in
 * any of them would cancel out: canaries check, on their own, that each
 * combination really reached the page.
 */
beforeAll(openBrowser, 60_000);
// A cold first launch on Windows can take ~20s to close (seen once after install)
afterAll(closeBrowser, 60_000);

/** `page`: inline style of a block around the switch, to change what it inherits */
const render = (styling: Styling, c: Combination, page?: string) => {
  const shot = snapshot(styling, c);
  return measure(styling.css, page === undefined ? shot : { ...shot, html: `<div style="${page}">${shot.html}</div>` }, SELECTORS, "all");
};

/**
 * Format 2 sets the root's weight to regular; format 1 left it to the page:
 * vanilla CSS gave the <button> the UA's 400, Tailwind's preflight inherited
 * the page's (harness.ts: 300). In Tailwind, format 1 is measured on a
 * regular-weight page, which shows what format 2 now pins everywhere.
 */
const BEFORE_PAGE = { vanilla: undefined, tailwind: "font-weight:400" } as const;

/** Properties where two measurements of the same element differ */
const differences = (a: Record<string, string>, b: Record<string, string>) =>
  [...new Set([...Object.keys(a), ...Object.keys(b)])].filter((p) => a[p] !== b[p]);

/** Each dimension of the combination, read back from the rendered page */
function canaries(m: Measured, c: Combination): string[] {
  const failed: string[] = [];
  const check = (ok: boolean, what: string) => ok || failed.push(`${label(c)}: ${what}`);
  check((m.root!.opacity === "1") !== c.disabled, `disabled → root opacity ${m.root!.opacity}`);
  check((m.root!["outline-style"] === "solid") === c.focusVisible, `focus-visible → outline ${m.root!["outline-style"]}`);
  check((m.thumb!.transform !== "none") === c.checked, `checked → thumb transform ${m.thumb!.transform}`);
  check((m.track!["transition-duration"] === "0s") === c.reducedMotion, `reduced motion → ${m.track!["transition-duration"]}`);
  return failed;
}

describe.each([
  ["vanilla", vanilla],
  ["tailwind", tailwind],
] as const)("switch, %s: computed styles in Chromium", (target, build) => {
  const page = BEFORE_PAGE[target];
  it("match the pre-migration recipe in every combination", async () => {
    const [now, then] = [await build(recipe), await build(before)];
    const mismatches: string[] = [];
    const failedCanaries: string[] = [];
    const thumbColor = new Map<string, string>();
    for (const c of combinations) {
      const [a, b] = [await render(now, c), await render(then, c, page)];
      for (const slot of Object.keys(SELECTORS)) {
        for (const p of differences(a[slot]!, b[slot]!)) mismatches.push(`${label(c)} ${slot}.${p}: ${a[slot]![p]} vs ${b[slot]![p]}`);
      }
      failedCanaries.push(...canaries(a, c));
      thumbColor.set(label(c), a.thumb!["background-color"]!);
      expect(Object.keys(a.root!).length, "computed property count").toBeGreaterThan(200);
    }
    expect(mismatches).toEqual([]);
    expect(failedCanaries).toEqual([]);
    // The theme reached the page: every light combination's thumb (color.bg) differs from its dark twin
    const sameInBothThemes = [...thumbColor]
      .filter(([key]) => key.startsWith("light "))
      .filter(([key, color]) => thumbColor.get(key.replace(/^light /, "dark ")) === color);
    expect(sameInBothThemes).toEqual([]);
    if (page !== undefined) {
      const [a, b] = [await render(now, combinations[0]!), await render(then, combinations[0]!)];
      expect(differences(a.root!, b.root!), "the regular-weight page is still needed").toContain("font-weight");
    }
  });

  it("the comparison catches a changed recipe", async () => {
    const changed = { ...recipe, slots: { ...recipe.slots, thumb: { ...recipe.slots!.thumb, opacity: "0.99" } } } as Recipe;
    const c = combinations[0]!;
    expect(differences((await render(await build(changed), c)).thumb!, (await render(await build(before), c, page)).thumb!)).toEqual(["opacity"]);
  });
});
