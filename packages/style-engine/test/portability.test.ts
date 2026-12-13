import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

import { classifyRecipe, defineRecipe, type Recipe } from "../src/recipe";

const COMPONENTS = join(import.meta.dirname, "../../core/components");
const load = (name: string) =>
  JSON.parse(readFileSync(join(COMPONENTS, name, "recipe.json"), "utf8")) as Recipe;
/** Switch before its format-2 migration (ADR-0001 phase 1): a recipe blocked for real reasons. */
const switchFormat1 = JSON.parse(
  readFileSync(join(import.meta.dirname, "fixtures/switch.format1.json"), "utf8"),
) as Recipe;
const names = readdirSync(COMPONENTS, { withFileTypes: true })
  .filter((e) => e.isDirectory())
  .map((e) => e.name)
  .sort();

describe("classifyRecipe on the shipped recipes (ADR-0001 phase 0 exit criteria)", () => {
  it("finds exactly the survey's tier-0 and the ADR-0001 phase 2 (tiers 1-2) components portable", () => {
    const portable = names.filter((n) => classifyRecipe(load(n)).native === "unverified");
    expect(portable).toEqual([
      "avatar",
      "box",
      "breadcrumb",
      "button",
      "code",
      "container",
      "divider",
      "empty-state",
      "field",
      "form",
      "heading",
      "icon-button",
      "inline",
      "input",
      "label",
      "pagination",
      "radio-group",
      "stack",
      "switch",
      "text",
      "textarea",
    ]);
  });

  it("switch (format 2, D8 V1): zero undecided, and its web blocks hold only cursor", () => {
    const { native, undecided, webOnly } = classifyRecipe(load("switch"));
    expect(native).toBe("unverified");
    expect(undecided).toEqual([]);
    expect(webOnly).toEqual({ root: ["cursor", "_disabled > cursor"] });
  });

  it("button (format 2, gate 2): zero undecided; web blocks hold only text and cursor affordances", () => {
    const { native, undecided, webOnly } = classifyRecipe(load("button"));
    expect(native).toBe("unverified");
    expect(undecided).toEqual([]);
    expect(webOnly).toEqual({
      root: [
        "whiteSpace",
        "userSelect",
        "cursor",
        "_disabled > cursor",
        "_loading > cursor",
        "variant.link: textUnderlineOffset",
      ],
    });
  });

  it("explains why the format-1 button was blocked, per declaration", () => {
    const { native, undecided } = classifyRecipe(
      JSON.parse(
        readFileSync(join(import.meta.dirname, "fixtures/button.format1.json"), "utf8"),
      ) as Recipe,
    );
    expect(native).toBe("blocked");
    expect(new Set(undecided.map((u) => `${u.property}: ${u.reason}`))).toEqual(
      new Set([
        "whiteSpace: web-only property",
        "userSelect: web-only property",
        "cursor: web-only property",
        "transition: needs a structured value",
        "outline: needs a structured value",
        "borderColor: multi-value shorthand",
        "animation: needs a structured value",
        "textUnderlineOffset: web-only property",
      ]),
    );
  });

  it("explains why the format-1 switch was blocked, per declaration", () => {
    const { native, undecided } = classifyRecipe(switchFormat1);
    expect(native).toBe("blocked");
    const reasons = new Set(undecided.map((u) => `${u.property}: ${u.reason}`));
    expect(reasons).toContain("--prism-switch-on: custom property");
    expect(reasons).toContain("cursor: web-only property");
    expect(reasons).toContain("background: color-mix()");
    expect(reasons).toContain("transform: calc()");
    expect(reasons).toContain("transition: needs a structured value");
  });

  it("locates undecided declarations by slot, origin and path", () => {
    const { undecided } = classifyRecipe(switchFormat1);
    expect(undecided).toContainEqual({
      slot: "root",
      origin: "base",
      path: "_checked",
      property: "--prism-switch-on",
      reason: "custom property",
    });
    expect(undecided).toContainEqual({
      slot: "thumb",
      origin: "size.sm",
      path: "slot:thumb",
      property: "--prism-switch-travel",
      reason: "custom property",
    });
  });

  it("reports web-only states", () => {
    const { undecided } = classifyRecipe(load("card"));
    expect(undecided.filter((u) => u.path.startsWith("_focusWithin"))).toEqual([
      { slot: "root", origin: "interactive.true", path: "_focusWithin", property: "_focusWithin", reason: "web-only state" },
    ]);
  });
});

describe("classifyRecipe rules (D1, D5)", () => {
  const one = (decl: Record<string, unknown>) =>
    classifyRecipe(defineRecipe({ name: "probe", format: 2, base: decl as never }));

  it.each([
    ["display", "inline-flex"],
    ["gap", "{space.2}"],
    ["padding", "2px"],
    ["width", "2.75rem"],
    ["width", "50%"],
    ["maxWidth", "none"],
    ["color", "currentColor"],
    ["borderColor", "#71717a"],
    ["background", "transparent"],
    ["lineHeight", "1.25"],
    ["fontWeight", "{weight.medium}"],
    ["position", "absolute"],
    ["overflow", "hidden"],
    ["boxShadow", "{shadow.sm}"],
    ["transform", "none"],
    ["marginInlineStart", "auto"],
  ])("%s: %s is portable", (property, value) => {
    // display: flex so container properties (gap) are judged alone
    expect(one({ display: "flex", [property]: value }).native).toBe("unverified");
  });

  it.each([
    ["cursor", "pointer", "web-only property"],
    ["--prism-x", "1", "custom property"],
    ["width", "calc(100% - 1rem)", "calc()"],
    ["width", "var(--prism-w, 1rem)", "var()"],
    ["maxWidth", "min(100%, 40rem)", "min()/max()/clamp()"],
    ["height", "100dvh", "viewport units"],
    ["width", "fit-content", "intrinsic sizing keyword"],
    ["display", "grid", "display: grid"],
    ["position", "fixed", "position: fixed"],
    ["overflow", "auto", "overflow: auto"],
    ["padding", "0 1rem", "multi-value shorthand"],
    ["fontFamily", "inherit", "CSS-wide keyword"],
    ["fontFamily", "Inter, sans-serif", "fontFamily must be a font token"],
    ["background", "linear-gradient(red, blue)", "gradient"],
    ["boxShadow", "inset 0 0 0 1px red", "needs a structured value"],
    ["transform", "translateX(-50%)", "needs a structured value"],
    ["animation", "prism-spin 1s linear infinite", "needs a structured value"],
  ])("%s: %s is undecided (%s)", (property, value, reason) => {
    const { native, undecided } = one({ [property]: value });
    expect(native).toBe("blocked");
    expect(undecided.map((u) => u.reason)).toEqual([reason]);
  });

  it("accepts structured transition, transform, outline and shadow values", () => {
    expect(
      one({
        transition: [{ property: "opacity", duration: "{duration.fast}" }],
        transform: [{ translateX: "0.875rem" }, { scale: 0.95 }],
        outline: { width: "{focus.ring-width}", style: "solid", color: "{color.ring}" },
        boxShadow: [{ x: "0", y: "1px", blur: "2px", color: "#0000000d" }],
      }).native,
    ).toBe("unverified");
  });

  it("rejects a % translation even when structured", () => {
    expect(one({ transform: [{ translateX: "-50%" }] }).undecided[0]?.reason).toBe(
      "transform[0].translateX: % translation",
    );
  });

  it("treats everything inside web blocks as web-only, never undecided", () => {
    const result = classifyRecipe(
      defineRecipe({
        name: "probe",
        format: 2,
        base: {
          display: "inline-flex",
          web: { cursor: "pointer", "--prism-x": "1" },
          _disabled: { opacity: "0.5", web: { cursor: "not-allowed" } },
        },
        slots: { label: { color: "{color.fg}", web: { whiteSpace: "nowrap" } } },
      } as never),
    );
    expect(result.native).toBe("unverified");
    expect(result.undecided).toEqual([]);
    expect(result.webOnly).toEqual({
      root: ["cursor", "--prism-x", "_disabled > cursor"],
      label: ["whiteSpace"],
    });
  });
});
