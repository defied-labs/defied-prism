// @vitest-environment jsdom
/**
 * The tailwind target merges a consumer's className with Prism's classes:
 * a conflicting utility replaces Prism's instead of stacking on it.
 */
import { rmSync } from "node:fs";
import path from "node:path";
import { createElement as h } from "react";
import { cleanup, render } from "@testing-library/react";
import { afterAll, afterEach, describe, expect, it } from "vitest";

import { generatedRoot, loadGenerated } from "./support/generated";

const NAMESPACE = "tailwind-merge";
afterEach(cleanup);
afterAll(() => rmSync(path.join(generatedRoot, NAMESPACE), { recursive: true, force: true }));

async function classesOf(component: string, exportName: string, props: Record<string, unknown>) {
  const m = await loadGenerated(component, "tailwind", `${NAMESPACE}/${component}`);
  const { container } = render(h(m[exportName], props, "x"));
  return (container.firstElementChild as HTMLElement).className.split(" ");
}

describe("tailwind className merging", () => {
  it("Badge: brand colors replace the status colors", async () => {
    const classes = await classesOf("badge", "Badge", {
      className: "bg-teal-500 text-white border-teal-700 min-h-8",
    });
    expect(classes).toEqual(expect.arrayContaining(["bg-teal-500", "text-white", "border-teal-700", "min-h-8"]));
    // Nothing else may set these properties, as a utility or arbitrary property
    const competing = classes.filter(
      (c) =>
        /^\[(background|color|border-color|min-height):/.test(c) ||
        /^(bg|border|min-h)-(?!solid$)/.test(c) ||
        /^text-\(|^text-(?!prism-)/.test(c),
    );
    expect(competing).toEqual(["bg-teal-500", "text-white", "border-teal-700", "min-h-8"]);
  });

  it("Button: background, padding, radius and height overrides win", async () => {
    const classes = await classesOf("button", "Button", {
      className: "bg-red-500 px-8 rounded-none min-h-12",
    });
    expect(classes).toEqual(expect.arrayContaining(["bg-red-500", "px-8", "rounded-none", "min-h-12"]));
    expect(classes.filter((c) => /^(bg|px|rounded|min-h)-/.test(c))).toEqual([
      "bg-red-500",
      "px-8",
      "rounded-none",
      "min-h-12",
    ]);
  });

  it("Card: border and shadow overrides replace the defaults", async () => {
    const classes = await classesOf("card", "Card", { className: "border-0 shadow-lg" });
    expect(classes).toEqual(expect.arrayContaining(["border-0", "shadow-lg"]));
    expect(classes).not.toContain("border");
    expect(classes.some((c) => c.startsWith("[box-shadow:"))).toBe(false);
  });
});
