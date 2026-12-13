import { readFileSync } from "node:fs";
import { join } from "node:path";
import { compileRecipeTailwind, type Recipe } from "@defied/prism-style-engine";
import { describe, expect, it } from "vitest";

import { slotClass } from "../lib/slots";
import { tailwindSlots } from "../tailwind";

describe("tailwindSlots", () => {
  const slots = tailwindSlots({
    root: {
      base: "bg-prism-primary text-prism-primary-fg px-prism-4 text-prism-sm leading-prism-tight rounded-prism-md font-prism-medium",
      variants: { size: { lg: "px-prism-6 text-prism-lg" } },
    },
  });

  it("consumer classes beat the component's for the same property", () => {
    expect(slotClass(slots, "root", {}, "bg-red-500 px-2 rounded-none")).toBe(
      "text-prism-primary-fg text-prism-sm leading-prism-tight font-prism-medium bg-red-500 px-2 rounded-none",
    );
  });

  it("knows Prism's scales: text color and text size don't clash", () => {
    expect(slotClass(slots, "root", {}, "text-prism-fg")).toContain("text-prism-sm");
    expect(slotClass(slots, "root", {}, "text-prism-fg")).not.toContain("text-prism-primary-fg");
    expect(slotClass(slots, "root", {}, "text-prism-md")).toContain("text-prism-primary-fg");
    expect(slotClass(slots, "root", {}, "text-prism-md")).not.toContain("text-prism-sm");
    // Plain Tailwind sizes/colors still resolve against Prism's
    expect(slotClass(slots, "root", {}, "text-base")).not.toContain("text-prism-sm");
    expect(slotClass(slots, "root", {}, "text-white")).not.toContain("text-prism-primary-fg");
  });

  it("a variant's class gives way to a consumer class for the same property", () => {
    const prefixed = tailwindSlots({
      root: { base: "px-prism-4", variants: { size: { lg: "data-[size=lg]:px-prism-6 data-[size=lg]:hover:px-prism-8" } } },
    });
    expect(slotClass(prefixed, "root", { size: "lg" }, "px-2")).toBe("data-[size=lg]:hover:px-prism-8 px-2");
  });

  it("plain slots are not merged", () => {
    expect(slotClass({ root: { base: "a px-4", variants: {} } }, "root", {}, "px-2")).toBe("a px-4 px-2");
  });
});

/**
 * The same, from what the compiler really emits: every variant class is
 * `data-[dimension=value]:`-prefixed so it weighs what vanilla CSS's
 * `[data-*]` selectors do, and a consumer's `className` must still replace it.
 */
describe("consumer classes against compiled recipes", () => {
  const compiled = (name: string) =>
    tailwindSlots(compileRecipeTailwind(JSON.parse(readFileSync(join(import.meta.dirname, `../components/${name}/recipe.json`), "utf8")) as Recipe).slots);
  const classes = (s: string) => s.split(" ");
  const badge = compiled("badge");
  const button = compiled("button");
  const solid = { status: "info", variant: "solid", size: "md" };

  it("the compiler prefixes variant classes (what the rest of this block relies on)", () => {
    expect(classes(slotClass(badge, "root", solid))).toContain("data-[variant=solid]:bg-(--badge-solid)");
  });

  it("replaces a variant's color, background and border", () => {
    const cls = classes(slotClass(badge, "root", solid, "bg-red-500 text-white border-red-700"));
    expect(cls).toEqual(expect.arrayContaining(["bg-red-500", "text-white", "border-red-700"]));
    expect(cls.filter((c) => /:(bg|text|border)-\(--badge/.test(c) || c === "data-[variant=solid]:border-transparent")).toEqual([]);
    // What the consumer didn't touch stays
    expect(cls).toContain("data-[size=md]:min-h-[1.5rem]");
  });

  it("replaces a size's padding and keeps the rest of the size", () => {
    const own = classes(slotClass(button, "root", { variant: "primary", size: "lg" }));
    const cls = classes(slotClass(button, "root", { variant: "primary", size: "lg" }, "px-2"));
    expect(own.some((c) => c.startsWith("data-[size=lg]:px-"))).toBe(true);
    expect(cls.filter((c) => c.startsWith("data-[size=lg]:px-"))).toEqual([]);
    expect(cls).toContain("px-2");
    expect(cls.filter((c) => c.startsWith("data-[size=lg]:") && !c.includes(":px-"))).toEqual(
      own.filter((c) => c.startsWith("data-[size=lg]:") && !c.includes(":px-")),
    );
  });

  it("keeps the variant's state classes: a plain class doesn't override hover, as anywhere in Tailwind", () => {
    const own = classes(slotClass(button, "root", { variant: "primary", size: "md" }));
    const hover = own.filter((c) => c.startsWith("data-[variant=primary]:") && c.includes("hover") && c.includes(":bg-"));
    expect(hover.length).toBeGreaterThan(0);
    const cls = classes(slotClass(button, "root", { variant: "primary", size: "md" }, "bg-red-500"));
    expect(cls).toEqual(expect.arrayContaining(hover));
    expect(cls.filter((c) => /^data-\[variant=primary\]:bg-/.test(c))).toEqual([]);
  });

  it("changes nothing without consumer classes", () => {
    const own = slotClass(badge, "root", solid);
    expect(classes(own)).toEqual(expect.arrayContaining(["data-[variant=solid]:bg-(--badge-solid)", "data-[status=info]:[--badge-bg:var(--prism-color-info-bg)]"]));
  });
});
