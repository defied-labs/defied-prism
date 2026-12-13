import { describe, expect, it } from "vitest";

import { compileRecipeCss, compileRecipeTailwind, flattenRecipe, type Recipe } from "../src/recipe";
import { longhands, tailwindVariants, variantKind } from "../src/recipe/state-ties";

/**
 * Equal-specificity rules on one element and property that can apply
 * together: vanilla CSS (and native) take the later one in the stylesheet,
 * Tailwind v4 the one whose variants it sorts later. Built-in variants
 * (`hover:`, `aria-*:`, `data-*:`) always sort before arbitrary ones
 * (`[&:is(…)]:`), whatever the class order, so the two can disagree.
 */
const probe = (r: Omit<Recipe, "name">) => ({ name: "tie", ...r }) as Recipe;
const all = (recipe: Recipe) => [
  () => flattenRecipe(recipe),
  () => compileRecipeCss(recipe, "vanilla"),
  () => compileRecipeCss(recipe, "modules"),
  () => compileRecipeTailwind(recipe),
];

/** The minimal repro: hovered + aria-current is blue in vanilla CSS, red in Tailwind */
const repro = probe({ base: { background: "white", _current: { background: "red" }, _hoverAny: { background: "blue" } } });

describe("equal-specificity state ties", () => {
  it("rejects a tie Tailwind resolves differently, in every target, naming slot, property, both states and the fix", () => {
    for (const run of all(repro)) {
      expect(run).toThrow(
        /Recipe "tie": "background" on slot root is set by \(_current\) and \(_hoverAny\) at equal specificity \(0,3,0\)/,
      );
    }
    expect(() => flattenRecipe(repro)).toThrow(/vanilla CSS picks \(_hoverAny\).*Tailwind picks \(_current\)/);
    expect(() => flattenRecipe(repro)).toThrow(`add a combined rule: "_current": { "_hoverAny": { "background": … } }`);
  });

  it("compiles once a more specific combined rule sets the property for both states", () => {
    const fixed = probe({
      base: {
        background: "white",
        _current: { background: "red", _hoverAny: { background: "purple" } },
        _hoverAny: { background: "blue" },
      },
    });
    for (const run of all(fixed)) expect(run).not.toThrow();
  });

  it("still rejects when the combined rule sets another property", () => {
    const partial = probe({
      base: { _current: { background: "red", _hoverAny: { color: "white" } }, _hoverAny: { background: "blue" } },
    });
    expect(() => flattenRecipe(partial)).toThrow(/"background" on slot root is set by \(_current\) and \(_hoverAny\)/);
  });

  it("still rejects when the combined rule needs a third condition", () => {
    const partial = probe({
      base: { _current: { background: "red", _hoverAny: { _focus: { background: "x" } } }, _hoverAny: { background: "blue" } },
    });
    expect(() => flattenRecipe(partial)).toThrow(/set by \(_current\) and \(_hoverAny\)/);
  });

  it.each([
    // Each pair ties in specificity and is written in the order Tailwind would reverse
    ["_hover vs _disabled (hover is gated by :enabled)", { _disabled: { _current: { opacity: "0.5" } }, _hover: { opacity: "0.9" } }, {}],
    ["_hover vs _ariaDisabled", { _ariaDisabled: { _current: { opacity: "0.5" } }, _hover: { opacity: "0.9" } }, {}],
    ["_hoverAny vs _ariaDisabled", { _ariaDisabled: { _focus: { opacity: "0.5" } }, _hoverAny: { opacity: "0.9" } }, {}],
    ["_open vs _closed (one data-state)", { _open: { opacity: "1" }, _closed: { opacity: "0" } }, {}],
    ["_horizontal vs _vertical", { _vertical: { width: "1px" }, _horizontal: { width: "100%" } }, {}],
    [
      "two values of one variant dimension",
      {},
      { tone: { a: { _current: { background: "red" } }, b: { _hoverAny: { background: "blue" } } } },
    ],
  ])("allows states that can't apply together: %s", (_name, base, variants) => {
    expect(() => flattenRecipe(probe({ base, variants } as never))).not.toThrow();
  });

  it.each([
    ["the arbitrary variant is written later", { _hoverAny: { background: "blue" }, _current: { background: "red" } }, {}],
    ["both set the same value", { _current: { background: "red" }, _hoverAny: { background: "red" } }, {}],
    ["specificities differ", { _current: { background: "red" }, _hover: { background: "blue" } }, {}],
    ["they set different properties", { _current: { background: "red" }, _hoverAny: { color: "blue" } }, {}],
    // Built-in vs built-in: Tailwind registers focus (44) before aria (52) before data (53)
    ["a built-in Tailwind sorts later is written later", { _focus: { background: "red" }, _selected: { background: "blue" } }, {}],
    ["a variant (data-*) after a base state (focus)", { _focus: { background: "red" } }, { size: { sm: { background: "blue" } } }],
    ["aria values in Tailwind's order (expanded < selected)", { _expanded: { color: "red" }, _selected: { color: "blue" } }, {}],
  ])("allows ties both targets order alike: %s", (_name, base, variants) => {
    for (const run of all(probe({ base, variants } as never))) expect(run).not.toThrow();
  });

  it.each([
    ["a built-in Tailwind sorts later is written earlier", { _selected: { background: "blue" }, _focus: { background: "red" } }, {}, /\(_selected\) and \(_focus\)/],
    ["aria values against Tailwind's order", { _selected: { color: "blue" }, _expanded: { color: "red" } }, {}, /\(_selected\) and \(_expanded\)/],
    [
      "a variant-scoped state after a base arbitrary state",
      { _current: { background: "red" } },
      { size: { sm: { _focus: { background: "blue" } } } },
      /\(_current\) and \(size\.sm _focus\)/,
    ],
    ["a part's states", { _current: { "part:icon": { color: "red" } }, "part:icon": { _hoverAny: { color: "blue" } } }, {}, /"color" on slot root part:icon/],
  ])("rejects ties the targets order differently: %s", (_name, base, variants, message) => {
    expect(() => flattenRecipe(probe({ base, variants } as never))).toThrow(message);
  });

  it("is conservative when Tailwind's order isn't known: the same variants in another order", () => {
    const recipe = probe({ base: { _focus: { _hoverAny: { color: "red" } }, _hoverAny: { _focus: { color: "blue" } } } });
    expect(() => flattenRecipe(recipe)).toThrow(/Tailwind's order for them can't be told statically/);
  });

  it("allows a root -> slot rule tying with the slot's own state: @scope and the arbitrary scope variant both win", () => {
    const recipe = probe({
      format: 2,
      base: { _checked: { "slot:track": { background: "red" } } },
      slots: { track: { _current: { background: "blue" }, _hoverAny: { background: "green", _current: { background: "x" } } } },
    });
    for (const run of all(recipe)) expect(run).not.toThrow();
  });

  it("checks web-only rules as the web targets emit them", () => {
    const recipe = probe({
      format: 2,
      base: { _current: { background: "red" }, _hoverAny: { background: "red", web: { background: "blue" } } },
    });
    expect(() => compileRecipeTailwind(recipe)).toThrow(/set by \(_current\) and \(_hoverAny\)/);
  });

  // Measured in Chromium against real Tailwind 4.3 before the guard knew
  // longhands: vanilla blue / 30px, Tailwind red / 10px
  it.each([
    [
      "a shorthand and one of its longhands",
      { _checked: { borderColor: "red" }, _invalid: { borderTopColor: "blue" } },
      /"border-color" and "border-top-color" on slot root are set by \(_checked\) and \(_invalid\)/,
    ],
    [
      "a logical side and the physical side it sets",
      { _current: { paddingInline: "10px" }, _hoverAny: { paddingLeft: "30px" } },
      /"padding-inline" and "padding-left" on slot root are set by \(_current\) and \(_hoverAny\)/,
    ],
  ])("rejects ties across states between %s", (_name, base, message) => {
    for (const run of all(probe({ base } as never))) expect(run).toThrow(message);
  });

  it("allows a shorthand and a longhand of another side, and a longhand after its shorthand in one block", () => {
    const recipe = probe({
      base: {
        borderWidth: "1px",
        borderInlineStartWidth: "2px",
        _checked: { borderColor: "red" },
        _invalid: { borderTopWidth: "3px", paddingLeft: "1px" },
        _current: { paddingRight: "2px" },
      },
    });
    for (const run of all(recipe)) expect(run).not.toThrow();
  });

  it("is covered by a combined rule that sets the shared longhand, not by one that sets only another", () => {
    const covered = probe({
      base: { _current: { paddingInline: "10px", _hoverAny: { paddingLeft: "20px" } }, _hoverAny: { paddingLeft: "30px" } },
    });
    expect(() => flattenRecipe(covered)).not.toThrow();
    const other = probe({
      base: { _current: { paddingInline: "10px", _hoverAny: { paddingRight: "20px" } }, _hoverAny: { paddingLeft: "30px" } },
    });
    expect(() => flattenRecipe(other)).toThrow(/"padding-inline" and "padding-left"/);
  });

  it("is not covered by a combined rule that holds only under one variant value", () => {
    // size.sm's combined rule outranks the base tie, but md never has it
    const recipe = probe({
      base: { background: "white", _current: { background: "red" }, _hoverAny: { background: "blue" } },
      variants: { size: { sm: { _current: { _hoverAny: { background: "purple" } } }, md: { padding: "1px" } } },
      defaultVariants: { size: "md" },
    } as never);
    expect(() => flattenRecipe(recipe)).toThrow(/"background" on slot root is set by \(_current\) and \(_hoverAny\)/);
  });
});

describe("longhands", () => {
  it.each([
    ["padding", ["padding-top", "padding-right", "padding-bottom", "padding-left"]],
    ["padding-inline", ["padding-left", "padding-right"]],
    ["margin-block-start", ["margin-top"]],
    ["margin-left", ["margin-left"]],
    ["inset-inline-end", ["right"]],
    ["border-color", ["border-top-color", "border-right-color", "border-bottom-color", "border-left-color"]],
    ["border-inline-start-width", ["border-left-width"]],
    ["border-top", ["border-top-width", "border-top-style", "border-top-color"]],
    ["border-start-end-radius", ["border-top-right-radius"]],
    ["gap", ["row-gap", "column-gap"]],
    ["outline", ["outline-width", "outline-style", "outline-color"]],
    ["background", expect.arrayContaining(["background-color", "background-image"])],
    ["color", ["color"]],
    ["outline-offset", ["outline-offset"]],
    ["--prism-x", ["--prism-x"]],
  ])("%s", (property, expected) => {
    expect(longhands(property)).toEqual(expected);
  });
});

describe("the guard's premise, from the classes the Tailwind target emits", () => {
  // Real Tailwind isn't a dependency of style-engine; the conformance package
  // builds these classes with @tailwindcss/node. Here: the repro's two classes
  // are one built-in and one arbitrary variant, which Tailwind v4 sorts by
  // kind (arbitrary last) rather than by class order.
  const swapped = compileRecipeTailwind(
    probe({ base: { _hoverAny: { background: "blue" }, _current: { background: "red" } } }),
  ).slots.root!.base.split(" ");

  it("_hoverAny compiles to built-in variants, _current to an arbitrary one", () => {
    const hover = swapped.find((c) => c.includes("hover:"))!;
    const current = swapped.find((c) => c.startsWith("[&:is([aria-current]"))!;
    expect(tailwindVariants(hover)).toEqual(["not-aria-disabled", "hover"]);
    expect(tailwindVariants(hover).map(variantKind)).toEqual(["built-in", "built-in"]);
    expect(tailwindVariants(current).map(variantKind)).toEqual(["arbitrary"]);
  });
});
