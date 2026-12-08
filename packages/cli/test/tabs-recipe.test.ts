/**
 * Tab panels rest untranslated: a translated box counts as scrollable
 * overflow, so panels waiting beside the selected one widened the page.
 * Panels move only while a change slides them (keyframes that don't hold),
 * and the root clips only during that slide, so at rest nothing (tab lists,
 * tooltips, menus) is clipped. Behavior: test/components{,-vue}/tabs.test.*.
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

describe("tabs recipe: nothing sticks out of Tabs at rest", () => {
  const { css } = compileRecipeCss(recipe, "modules");

  it("CSS: the root clips only while panels slide, with the focus ring as clip margin", () => {
    expect(rule(css, /^\.[\w-]+$/)).not.toMatch(/overflow/);
    const sliding = rule(css, /^\.[\w-]+\[data-sliding\]$/);
    expect(sliding).toContain("overflow-x: clip;");
    expect(sliding).toContain("overflow-y: clip;");
    expect(sliding).toContain("overflow-clip-margin: var(--prism-tabs-ring);");
  });

  it("CSS: panels have no resting transform; they animate only while entering or exiting", () => {
    const panel = rule(css, /^\.[\w-]*panel[\w-]*$/);
    expect(panel).not.toMatch(/transform|transition/);
    expect(panel).toContain("--prism-tabs-ring:");
    expect(rule(css, /panel[\w-]*\[data-motion="enter"\]$/)).toMatch(/animation: prism-swap-in /);
    expect(rule(css, /panel[\w-]*\[data-motion="exit"\]$/)).toMatch(/animation: prism-swap-out /);
  });

  it("tokens.css defines the slide keyframes without holding the end state", () => {
    const tokens = buildTokensCss();
    for (const name of ["prism-swap-in", "prism-swap-out"]) expect(tokens).toContain(`@keyframes ${name} {`);
    expect(rule(css, /panel[\w-]*\[data-motion="exit"\]$/)).not.toMatch(/forwards|both/);
  });

  it("Tailwind: the clip is scoped to data-sliding and the panel animations to data-motion", () => {
    const { slots } = compileRecipeTailwind(recipe);
    const root = slots.root?.base.split(/\s+/) ?? [];
    expect(root).toContain("data-sliding:[overflow-x:clip]");
    expect(root.some((c) => c.startsWith("[overflow"))).toBe(false);
    const panel = slots.panel?.base ?? "";
    expect(panel).toMatch(/data-\[motion=enter\]:\[animation:prism-swap-in_/);
    expect(panel).toMatch(/data-\[motion=exit\]:\[animation:prism-swap-out_/);
    expect(panel).not.toMatch(/\[transform:/);
  });
});
