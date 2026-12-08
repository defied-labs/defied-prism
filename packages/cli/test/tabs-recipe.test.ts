/**
 * Tabs motion (data-motion = cross-fade | slide | none) as CSS.
 *
 * Panels rest untranslated in every mode: a translated box counts as
 * scrollable overflow, so panels waiting beside the selected one widened the
 * page. cross-fade transitions opacity/visibility (paint only, reverses
 * smoothly when interrupted). slide translates the two swapping panels with
 * keyframes that don't hold, and the root clips only during that slide.
 * Behavior: test/components{,-vue}/tabs.test.*.
 */
import { compileRecipeCss, compileRecipeTailwind } from "@defied/prism-style-engine";
import { buildTokensCss } from "@defied/prism-tokens";
import { describe, expect, it } from "vitest";

import { readRegistryComponent } from "./support/generated";

const { recipe } = readRegistryComponent("tabs");

/** Declarations of the first rule whose selector matches. */
function rule(css: string, selector: RegExp): string {
  for (const [, sel, body] of css.matchAll(/([^{}]+)\{([^}]*)\}/g)) {
    if (selector.test(sel!.trim())) return body!;
  }
  throw new Error(`no rule matching ${selector}`);
}

/** Declarations of every rule whose selector matches, joined. */
function rules(css: string, selector: RegExp): string {
  return [...css.matchAll(/([^{}]+)\{([^}]*)\}/g)]
    .filter(([, sel]) => selector.test(sel!.trim()))
    .map(([, , body]) => body)
    .join("\n");
}

describe("tabs recipe: motion", () => {
  const { css } = compileRecipeCss(recipe, "modules");

  it("defaults to cross-fade", () => {
    expect(recipe.defaultVariants?.motion).toBe("cross-fade");
    expect(Object.keys(recipe.variants?.motion ?? {}).sort()).toEqual(["cross-fade", "none", "slide"]);
  });

  it("at rest nothing is clipped, translated or animated", () => {
    expect(rule(css, /^\.[\w-]+$/)).not.toMatch(/overflow|clip/);
    // Rest-state panel: no transform, no clip-path (it would cut shadows and
    // popovers inside the panel), no animation
    expect(rules(css, /^\.[\w-]*panel[\w-]*$/)).not.toMatch(/transform|clip-path|animation/);
  });

  it("cross-fade: inactive panels fade out (opacity + visibility transition), nothing slides", () => {
    // The active panel transitions opacity only: a visibility transition there
    // would keep it visible for a moment after a hidden ancestor hides it
    const active = rule(css, /panel[\w-]*\[data-motion="cross-fade"\]$/);
    expect(active).toMatch(/transition: opacity /);
    expect(active).not.toMatch(/visibility/);
    const inactive = rule(css, /panel[\w-]*\[data-motion="cross-fade"\]\[data-state="inactive"\]$/);
    expect(inactive).toContain("opacity: 0;");
    expect(inactive).toMatch(/transition: opacity .+, visibility /);
    expect(rules(css, /\[data-motion="cross-fade"\]/)).not.toMatch(/animation|transform|overflow/);
  });

  it("none: no transition, animation or clip", () => {
    expect(rules(css, /\[data-motion="none"\]/)).not.toMatch(/transition|animation|overflow/);
  });

  it("slide: the root clips only while sliding, with a literal clip margin (Chrome drops calc() there)", () => {
    const sliding = rule(css, /^\.[\w-]+\[data-motion="slide"\]\[data-sliding\]$/);
    expect(sliding).toContain("overflow-x: clip;");
    expect(sliding).toContain("overflow-y: clip;");
    expect(sliding).toMatch(/overflow-clip-margin: \d+px;/);
  });

  it("slide: panels animate only while entering or exiting, and the keyframes don't hold", () => {
    const enter = rule(css, /panel[\w-]*\[data-motion="slide"\]\[data-swap="enter"\]$/);
    const exit = rule(css, /panel[\w-]*\[data-motion="slide"\]\[data-swap="exit"\]$/);
    // CSS Modules carries animation values in a custom property, so bundlers
    // don't rename the global keyframes
    expect(enter).toMatch(/--prism-animation-value: prism-swap-in /);
    expect(exit).toMatch(/--prism-animation-value: prism-swap-out /);
    expect(enter).toContain("animation: var(--prism-animation-value);");
    expect(enter + exit).not.toMatch(/forwards|both/);
  });

  it("tokens.css: slide keyframes don't force visibility past a hidden ancestor", () => {
    const tokens = buildTokensCss();
    for (const name of ["prism-swap-in", "prism-swap-out"]) {
      const body = tokens.match(new RegExp(`@keyframes ${name} \\{([\\s\\S]*?)\\n\\}`))?.[1];
      expect(body, name).toBeDefined();
      expect(body).not.toMatch(/visibility/);
    }
  });

  it("Tailwind: each mode's styles are scoped to its data-motion value", () => {
    const { slots } = compileRecipeTailwind(recipe);
    const root = Object.values(slots.root?.variants?.motion ?? {}).join(" ");
    expect(root).toContain("data-sliding:[overflow-x:clip]");
    expect(slots.root?.base ?? "").not.toMatch(/overflow/);
    const panel = slots.panel?.variants?.motion ?? {};
    expect(panel.slide).toMatch(/data-\[swap=enter\]:\[animation:prism-swap-in_/);
    expect(panel.slide).toMatch(/data-\[swap=exit\]:\[animation:prism-swap-out_/);
    expect(panel["cross-fade"]).toMatch(/data-\[state=inactive\]:opacity-0|data-\[state=inactive\]:\[opacity:0\]/);
    expect(slots.panel?.base ?? "").not.toMatch(/\[transform:|clip-path/);
  });
});
