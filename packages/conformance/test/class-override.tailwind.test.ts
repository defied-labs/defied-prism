import { compile } from "@tailwindcss/node";
import { slotClass, variantData } from "@defied/prism-core";
import { tailwindSlots } from "@defied/prism-core/tailwind";
import { compileRecipeTailwind } from "@defied/prism-style-engine";
import { buildTailwindCss } from "@defied/prism-tokens";
import { afterAll, beforeAll, describe, expect, it } from "vitest";

import { closeBrowser, measure, openBrowser } from "./harness";
import { shipped } from "./specs/load";

/**
 * A consumer's `className` replaces what a variant sets, in a real browser:
 * the Tailwind target prefixes variant classes (`data-[variant=solid]:`) so
 * they weigh what vanilla CSS's selectors do, and `slotClass` must still let
 * a plain consumer class win for the same property (core CHANGELOG 0.2).
 */
beforeAll(openBrowser, 60_000);
afterAll(closeBrowser, 60_000);

const RED_500 = "oklch(0.637 0.237 25.331)";

async function render(name: string, variants: Record<string, string>, className: string) {
  const slots = tailwindSlots(compileRecipeTailwind(shipped(name)).slots);
  const classes = slotClass(slots, "root", variants, className);
  const compiler = await compile(`@import "tailwindcss";\n${buildTailwindCss()}`, { base: import.meta.dirname, onDependency() {} });
  const css = compiler.build(classes.split(" "));
  const attributes = Object.entries(variantData(variants))
    .map(([k, v]) => `${k}="${v}"`)
    .join(" ");
  const html = `<div class="light"><span id="x" ${attributes} class="${classes}">Label</span></div>`;
  return (await measure(css, { html }, { x: "#x" }, ["backgroundColor", "paddingLeft", "minHeight"])).x!;
}

describe("Tailwind: consumer className against variant classes, in Chromium", () => {
  it("bg-red-500 replaces a solid badge's background; what it doesn't touch keeps the variant's value", async () => {
    const variants = { status: "info", variant: "solid", size: "md" };
    const [own, overridden] = [await render("badge", variants, ""), await render("badge", variants, "bg-red-500")];
    expect(own.backgroundColor).not.toBe(overridden.backgroundColor);
    expect(overridden.backgroundColor).toBe(RED_500);
    expect(overridden.minHeight).toBe(own.minHeight);
  });

  it("px-0 replaces a size's padding", async () => {
    const variants = { variant: "primary", size: "lg" };
    const [own, overridden] = [await render("button", variants, ""), await render("button", variants, "px-0")];
    expect(own.paddingLeft).not.toBe("0px");
    expect(overridden.paddingLeft).toBe("0px");
  });
});
