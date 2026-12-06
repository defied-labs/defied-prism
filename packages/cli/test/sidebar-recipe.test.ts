/**
 * The mobile sidebar panel (data-state open/closed) is fixed to the viewport
 * edges with `height: auto`. The desktop base pins `align-self: flex-start`
 * for the sticky column; browsers apply `align-self` to absolutely positioned
 * boxes, so unless the mobile states reset it the panel shrinks to its content.
 */
import { compileRecipeCss, compileRecipeTailwind } from "@defied/prism-style-engine";
import { describe, expect, it } from "vitest";

import { readRegistryComponent } from "./support/generated";

const { recipe } = readRegistryComponent("sidebar");

function rootRule(css: string, state: string): string {
  const match = new RegExp(`\\.[\\w-]+\\[data-state="${state}"\\] \\{([^}]*)\\}`).exec(css);
  if (!match?.[1]) throw new Error(`no root rule for data-state="${state}"`);
  return match[1];
}

describe("sidebar recipe: mobile panel spans the viewport height", () => {
  it.each(["open", "closed"])("CSS: [data-state=%s] stretches instead of shrinking to content", (state) => {
    const { css } = compileRecipeCss(recipe, "modules");
    const rule = rootRule(css, state);
    expect(rule).toContain("align-self: stretch;");
    expect(rule).toContain("position: fixed;");
  });

  it("CSS: the desktop sticky column keeps align-self: flex-start", () => {
    const { css } = compileRecipeCss(recipe, "modules");
    const base = /\.[\w-]+ \{([^}]*)\}/.exec(css)?.[1] ?? "";
    expect(base).toContain("align-self: flex-start;");
  });

  it("Tailwind: open and closed states override the flex-start base", () => {
    const root = compileRecipeTailwind(recipe).slots.root;
    if (!root) throw new Error("no root slot");
    const classes = root.base.split(/\s+/);
    expect(classes).toContain("[align-self:flex-start]");
    expect(classes).toContain("data-[state=open]:[align-self:stretch]");
    expect(classes).toContain("data-[state=closed]:[align-self:stretch]");
  });
});
