import { describe, expect, it } from "vitest";

import { classifyRecipe, compileRecipeCss, compileRecipeTailwind, type Recipe } from "../src/recipe";

/** ADR-0001 D3.2: `slot:` keys at the top level of a root state block style that slot while the root is in the state. */
const probe = (r: Omit<Recipe, "name" | "format">) => ({ name: "probe", format: 2, ...r }) as Recipe;
const css = (r: Recipe) => compileRecipeCss(r, "vanilla").css;
/** A root -> slot block: scoped to the root in its state, down to the next instance */
const scoped = (condition: string, own: string, declaration: string, root = ".prism-probe") =>
  `@scope (${root}${condition}) to (${root}) {\n  :where(:scope)${root}${condition} ${own} {\n    ${declaration}\n  }\n}`;
/** The Tailwind form of the same condition */
const tw = (condition: string) =>
  `[.prism-probe${condition}_&:not(:where(.prism-probe${condition}_.prism-probe:not(${condition})_&))]:`;
const CHECKED = `:is(:checked,[aria-checked="true"])`;
const CHECKED_TW = `:is(:checked,[aria-checked='true'])`;

const toggle = probe({
  base: { _checked: { "slot:track": { backgroundColor: "{color.primary}" } } },
  slots: { track: { backgroundColor: "{color.border}" }, thumb: { display: "block" } },
  variants: {
    size: {
      sm: { _checked: { "slot:thumb": { transform: [{ translateX: "0.875rem" }] } } },
      md: { _checked: { "slot:thumb": { transform: [{ translateX: "1.25rem" }] } } },
    },
  },
});

describe("root -> slot rules: CSS", () => {
  it("select the slot under the root in that state, down to the next instance", () => {
    expect(css(toggle)).toContain(scoped(CHECKED, ".prism-probe-track", "background-color: var(--prism-color-primary);"));
  });

  it("put a variant's condition on the root, next to the state", () => {
    expect(css(toggle)).toContain(
      scoped(`[data-size="sm"]${CHECKED}`, ".prism-probe-thumb", "transform: translateX(0.875rem);"),
    );
  });

  it("combine nested root states", () => {
    const recipe = probe({
      base: { _checked: { _disabled: { "slot:track": { opacity: "{opacity.disabled}" } } } },
      slots: { track: {} },
    });
    expect(css(recipe)).toContain(
      `@scope (.prism-probe${CHECKED}:disabled) to (.prism-probe) {\n  :where(:scope).prism-probe${CHECKED}:disabled .prism-probe-track {`,
    );
  });

  it("use the module class names in CSS Modules", () => {
    expect(compileRecipeCss(toggle, "modules").css).toContain(`@scope (.root${CHECKED}) to (.root) {\n  :where(:scope).root${CHECKED} .track {`);
  });

  it("let a web block inside the slot override its portable value on web", () => {
    const recipe = probe({
      base: { _checked: { "slot:track": { backgroundColor: "{color.primary}", web: { backgroundColor: "{color.ring}" } } } },
      slots: { track: {} },
    });
    expect(css(recipe)).toContain("background-color: var(--prism-color-ring);");
    expect(css(recipe)).not.toContain("background-color: var(--prism-color-primary);");
  });
});

describe("root -> slot rules: Tailwind", () => {
  const { slots } = compileRecipeTailwind(toggle);

  it("anchor on the root's plain class, added only when a rule needs it", () => {
    expect(slots.root!.base.split(" ")).toContain("prism-probe");
    const plain = compileRecipeTailwind(probe({ base: { display: "flex" } }));
    expect(plain.slots.root!.base).not.toContain("prism-probe");
  });

  it("spell out the vanilla selector, leaving out slots under a nested instance that doesn't match", () => {
    expect(slots.track!.base).toContain(`${tw(CHECKED_TW)}bg-prism-primary`);
    // The variant's attribute stays on the root, as in vanilla CSS
    expect(slots.thumb!.variants.size!.sm).toBe(`${tw(`[data-size='sm']${CHECKED_TW}`)}[transform:translateX(0.875rem)]`);
  });

  it.each([
    ["_expanded", "[aria-expanded='true']"],
    ["_open", "[data-state='open']"],
    ["_focusVisible", ":focus-visible"],
    // No @media (hover: hover) wrapper: vanilla :hover has none either
    ["_hover", ":hover:enabled:not([aria-disabled='true'])"],
  ])("map %s to %s", (state, condition) => {
    const { slots } = compileRecipeTailwind(
      probe({ base: { [state]: { "slot:track": { opacity: "{opacity.disabled}" } } }, slots: { track: {} } }),
    );
    expect(slots.track!.base).toBe(`${tw(condition)}opacity-(--prism-opacity-disabled)`);
  });

  it("gives a variant's own classes the attribute's specificity, as vanilla CSS does", () => {
    const { slots } = compileRecipeTailwind(
      probe({
        base: {},
        slots: { track: {} },
        variants: { size: { sm: { "slot:track": { _open: { opacity: "0.3" } } }, a_b: { opacity: "0.2" } } },
      }),
    );
    expect(slots.track!.variants.size!.sm).toBe("data-[size=sm]:data-[state=open]:[opacity:0.3]");
    // "_" means a space in Tailwind; escaped, it stays an underscore
    expect(slots.root!.variants.size!.a_b).toBe(String.raw`data-[size=a\_b]:[opacity:0.2]`);
  });

  it.each(["1.5", "a b", 'a"b', "-x", ""])("rejects the variant value %j", (value) => {
    expect(() => css(probe({ base: {}, variants: { size: { [value]: { opacity: "0.5" } } } }))).toThrow(
      /must be letters, digits, "-" or "_"/,
    );
  });

  it("keeps the slot's own states after the root's condition", () => {
    const { slots } = compileRecipeTailwind(
      probe({ base: { _checked: { "slot:track": { _focus: { opacity: "0.5" } } } }, slots: { track: {} } }),
    );
    expect(slots.track!.base).toBe(`${tw(CHECKED_TW)}focus:[opacity:0.5]`);
  });
});

describe("root -> slot rules: where they may appear", () => {
  it.each([
    ["on a slot's own state", { base: {}, slots: { track: { _checked: { "slot:thumb": { opacity: "0" } } }, thumb: {} } }, /only allowed at the top level of a variant, or of a state block on the root/],
    ["inside a part", { base: { _checked: { "part:icon": { "slot:track": { opacity: "0" } } } }, slots: { track: {} } }, /only allowed/],
    ["at the root without a state", { base: { "slot:track": { opacity: "0" } }, slots: { track: {} } }, /only allowed/],
    ["nested in a scoped slot", { base: { _checked: { "slot:track": { "slot:thumb": { opacity: "0" } } } }, slots: { track: {}, thumb: {} } }, /only allowed/],
    ["targeting an undeclared slot", { base: { _checked: { "slot:ghost": { opacity: "0" } } } }, /"slot:ghost" .* is not a declared slot/],
    ["targeting the root", { base: { _checked: { "slot:root": { opacity: "0" } } }, slots: { track: {} } }, /"slot:root" .* is not a declared slot/],
  ])("rejects slot keys %s", (_name, recipe, message) => {
    expect(() => css(probe(recipe as never))).toThrow(message);
  });

  it("rejects parts inside a root -> slot rule (Tailwind would let them leak into nested instances)", () => {
    const recipe = probe({ base: { _open: { "slot:content": { "part:icon": { opacity: "0.5" } } } }, slots: { content: {} } });
    expect(() => css(recipe)).toThrow(/"part:icon" .*parts aren't supported inside a root -> slot rule yet/);
  });

  it.each([
    ["two root states", { _open: { "slot:track": { opacity: "0.2" } }, _checked: { "slot:track": { opacity: "0.3" } } }, {}],
    ["a root state and a variant's", { _open: { _selected: { "slot:track": { opacity: "0.2" } } } }, { a: { b: { _open: { "slot:track": { opacity: "0.3" } } } } }],
  ])("rejects root -> slot rules tying on one slot property: %s", (_name, base, variants) => {
    expect(() => css(probe({ base, slots: { track: {} }, variants } as never))).toThrow(/of equal specificity\. Tailwind can't order them/);
  });

  it.each([
    ["different properties", { _open: { "slot:track": { opacity: "0.2" } }, _checked: { "slot:track": { width: "1px" } } }, {}],
    ["exclusive values of one dimension", {}, { a: { b: { _open: { "slot:track": { opacity: "0.2" } } }, c: { _checked: { "slot:track": { opacity: "0.3" } } } } }],
    ["unequal specificity", { _open: { "slot:track": { opacity: "0.2" } }, _checked: { _selected: { "slot:track": { opacity: "0.3" } } } }, {}],
  ])("allows root -> slot rules with %s", (_name, base, variants) => {
    expect(() => css(probe({ base, slots: { track: {} }, variants } as never))).not.toThrow();
  });

  it("rejects slot keys inside _placeholder (the browser drops ::placeholder .slot)", () => {
    const recipe = probe({ base: { _placeholder: { "slot:icon": { color: "{color.fg}" } } }, slots: { icon: {} } });
    expect(() => css(recipe)).toThrow(/"slot:icon" can't be nested in _placeholder/);
  });

  it.each([
    ["an undeclared slot", { base: {}, variants: { size: { sm: { "slot:ghost": { opacity: "0" } } } } }, /"slot:ghost" in size.sm is not a declared slot/],
    ["the root", { base: {}, slots: { track: {} }, variants: { size: { sm: { "slot:root": { opacity: "0" } } } } }, /"slot:root" in size.sm is not a declared slot/],
    ["a non-object", { base: {}, slots: { track: {} }, variants: { size: { sm: { "slot:track": "x" } } } }, /"slot:track" in size.sm is not a declared slot/],
  ])("rejects a variant's top-level slot key targeting %s", (_name, recipe, message) => {
    expect(() => css(probe(recipe as never))).toThrow(message);
  });

  it("compiles a variant's top-level slot key onto the slot", () => {
    const recipe = probe({ base: {}, slots: { track: {} }, variants: { size: { sm: { "slot:track": { width: "2rem" } } } } });
    expect(css(recipe)).toContain('.prism-probe-track[data-size="sm"] {\n  width: 2rem;\n}');
  });

  it("rejects two sources owning the same slot property in the same root state", () => {
    const recipe = probe({
      base: { _checked: { "slot:track": { backgroundColor: "{color.primary}" } } },
      slots: { track: {} },
      variants: { size: { sm: { _checked: { "slot:track": { backgroundColor: "{color.ring}" } } } } },
    });
    expect(() => css(recipe)).toThrow(/"background-color" \(slot track root_checked\) is set by base and size/);
  });

  it("keeps a root state rule and the slot's own state rule apart", () => {
    const recipe = probe({
      base: { _checked: { "slot:track": { opacity: "0.5" } } },
      slots: { track: { _checked: { opacity: "1" } } },
    });
    expect(css(recipe)).toContain(scoped(CHECKED, ".prism-probe-track", "opacity: 0.5;"));
    expect(css(recipe)).toContain('.prism-probe-track:is(:checked,[aria-checked="true"]) {\n  opacity: 1;\n}');
  });

  it("are portable: classified under the slot they style", () => {
    const { native, undecided } = classifyRecipe(toggle);
    expect(native).toBe("unverified");
    expect(undecided).toEqual([]);
  });
});

describe("format 2 (ADR-0001 §1)", () => {
  it.each([
    ["a web block", { base: { web: { cursor: "pointer" } } }, "a web block"],
    ["a structured value", { base: { transition: [{ property: "opacity", duration: "1ms" }] } }, "a structured transition"],
    ["a root -> slot rule", { base: { _checked: { "slot:track": { opacity: "0" } } }, slots: { track: {} } }, "a root -> slot rule (slot:track)"],
    ["a construct nested in a variant", { base: {}, variants: { size: { sm: { _hover: { web: { cursor: "pointer" } } } } } }, "a web block"],
  ])("is required for %s", (_name, recipe, found) => {
    expect(() => css({ name: "probe", ...recipe } as Recipe)).toThrow(`Recipe "probe" uses ${found}: add "format": 2.`);
  });

  it("is optional for format-1 recipes, and accepted on them", () => {
    expect(() => css({ name: "probe", base: { display: "flex", transition: "opacity 1ms" } } as Recipe)).not.toThrow();
    expect(() => css(probe({ base: { display: "flex" } }))).not.toThrow();
  });

  it("accepts an explicit format 1", () => {
    expect(() => css({ name: "probe", format: 1, base: { display: "flex" } } as Recipe)).not.toThrow();
  });

  it("rejects any newer format with the update message", () => {
    expect(() => css({ name: "probe", format: 3, base: {} } as unknown as Recipe)).toThrow(/is format 3, but this version reads recipe formats 1 to 2/);
  });

  it("reports a malformed block before a missing format", () => {
    expect(() => css({ name: "probe", base: { web: { web: {} } } } as Recipe)).toThrow(/can't be nested/);
  });
});
