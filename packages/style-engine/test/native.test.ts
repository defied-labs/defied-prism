import { NATIVE_KEYFRAMES } from "@defied/prism-tokens";
import { describe, expect, it } from "vitest";

import { compileRecipeCss, lowerRecipeNative, specificity, type Recipe } from "../src/recipe";
import { TRANSITION_INITIAL } from "../src/recipe/native";

/** ADR-0001 Contracts §6. */
const probe = (r: Omit<Recipe, "name" | "format">) => ({ name: "probe", format: 2, ...r }) as Recipe;
const rules = (r: Recipe) => lowerRecipeNative(r).rules;

describe("lowerRecipeNative: preconditions", () => {
  it("refuses a blocked recipe and lists every undecided declaration", () => {
    const blocked = probe({ base: { width: "calc(1px + 1rem)", _focusWithin: { opacity: "0.5" } } });
    expect(() => lowerRecipeNative(blocked)).toThrow(/can't be lowered to native; undecided:\n {2}root base - width: calc\(\)\n {2}root base _focusWithin _focusWithin: web-only state/);
  });

  it("refuses a part's own state, which has no native source yet", () => {
    const recipe = probe({ base: { "part:icon": { _hover: { opacity: "0.5" } } } });
    expect(() => lowerRecipeNative(recipe)).toThrow(/root part:icon > _hover: a part's own state has no native source yet/);
  });
});

describe("lowerRecipeNative: conditions", () => {
  const recipe = probe({
    base: {
      opacity: "1",
      _hover: { opacity: "0.9" },
      _checked: { "slot:track": { backgroundColor: "{color.primary}" } },
      "part:icon": { width: "1em" },
      _disabled: { "part:icon": { opacity: "0.5" } },
    },
    slots: { track: { _selected: { backgroundColor: "{color.muted}" } } },
    variants: { size: { sm: { _checked: { "slot:track": { width: "1rem" } } } } },
  });
  const find = (slot: string, property: string) =>
    rules(recipe).filter((r) => r.target.slot === slot && !r.target.part && property in r.style);

  it("puts the root's own states in root, a slot's own states in self", () => {
    expect(find("root", "opacity").map((r) => r.when)).toEqual([{}, { root: ["hover"] }]);
    expect(find("track", "backgroundColor").map((r) => r.when)).toEqual([{ self: ["selected"] }, { root: ["checked"] }]);
  });

  it("combines a variant with the root's state for a root -> slot rule", () => {
    expect(find("track", "width")).toEqual([{ target: { slot: "track" }, when: { variants: { size: "sm" }, root: ["checked"] }, style: { width: "1rem" } }]);
  });

  it("targets parts, with the states of the element they sit in", () => {
    expect(rules(recipe).filter((r) => r.target.part === "icon")).toEqual([
      { target: { slot: "root", part: "icon" }, when: {}, style: { width: "1em" } },
      { target: { slot: "root", part: "icon" }, when: { root: ["disabled"] }, style: { opacity: "0.5" } },
    ]);
  });

  it("lowers _placeholder's color to placeholderColor", () => {
    const input = probe({ base: { color: "{color.fg}", _placeholder: { color: "{color.muted-fg}" } } });
    expect(rules(input).find((r) => "placeholderColor" in r.style)).toEqual({
      target: { slot: "root" },
      when: {},
      style: { placeholderColor: "{color.muted-fg}" },
    });
  });
});

describe("lowerRecipeNative: cascade order", () => {
  it("sorts by the specificity of the CSS selector, whatever the authoring order", () => {
    // `.prism-probe:hover:enabled:not(...)` (0,4,0) beats `.prism-probe[data-tone="x"]` (0,2,0)
    const recipe = probe({
      base: { _hover: { opacity: "0.9" } },
      variants: { tone: { x: { opacity: "0.5" } } },
    });
    expect(rules(recipe).map((r) => r.when)).toEqual([{ variants: { tone: "x" } }, { root: ["hover"] }]);
  });

  it("keeps stylesheet order between equal specificities", () => {
    // Written _disabled first: the other order is a tie Tailwind resolves the other way (state-ties.test.ts)
    const recipe = probe({ base: { _disabled: { opacity: "0.4" }, _checked: { opacity: "0.5" } } });
    expect(rules(recipe).map((r) => r.when)).toEqual([{ root: ["disabled"] }, { root: ["checked"] }]);
  });

  it("drops web declarations, but keeps the portable value a web block overrides", () => {
    const recipe = probe({ base: { display: "flex", web: { display: "grid", cursor: "pointer" } } });
    expect(rules(recipe)).toEqual([
      { target: { slot: "root" }, when: {}, style: { flexDirection: "row" } },
      { target: { slot: "root" }, when: {}, style: { display: "flex" } },
    ]);
  });

  it("follows the web stylesheet when a web block moves a state's rule later", () => {
    // On web, the web block's _checked lands after _disabled, so checked wins when both apply; native must agree
    const recipe = probe({ base: { _checked: { opacity: "0.5" }, _disabled: { opacity: "0.4" }, web: { _checked: { opacity: "0.6" } } } });
    expect(rules(recipe).map((r) => [r.when, r.style])).toEqual([
      [{ root: ["disabled"] }, { opacity: "0.4" }],
      [{ root: ["checked"] }, { opacity: "0.5" }],
    ]);
  });

  it("keeps a state and a variant apart when they compile to one selector", () => {
    // _horizontal and orientation=horizontal are both `.prism-probe[data-orientation="horizontal"]`
    const recipe = probe({ base: { _horizontal: { opacity: "0.5" } }, variants: { orientation: { horizontal: { width: "1rem" } } } });
    expect(compileRecipeCss(recipe).css.match(/\[data-orientation="horizontal"\] \{/g)).toHaveLength(1);
    expect(rules(recipe).map((r) => [r.when, r.style])).toEqual([
      [{ root: ["horizontal"] }, { opacity: "0.5" }],
      [{ variants: { orientation: "horizontal" } }, { width: "1rem" }],
    ]);
  });

  it("puts a root -> slot rule after an unscoped one of equal specificity (scope proximity)", () => {
    // `@scope (.prism-probe[data-state="open"]) { & .prism-probe-track }` and the later
    // `.prism-probe-track[data-a="b"][data-state="open"]` tie at (0,3,0); the scoped one wins
    const recipe = probe({
      base: { _open: { "slot:track": { opacity: "0.2" } } },
      slots: { track: {} },
      variants: { a: { b: { "slot:track": { _open: { opacity: "0.3" } } } } },
    });
    const track = rules(recipe).filter((r) => r.target.slot === "track");
    expect(track.map((r) => r.style.opacity)).toEqual(["0.3", "0.2"]);
  });

  it("is deterministic and survives JSON", () => {
    const recipe = probe({ base: { opacity: "1", transition: [{ property: "opacity", duration: "{duration.fast}" }] } });
    const lowered = lowerRecipeNative(recipe);
    expect(lowerRecipeNative(recipe)).toEqual(lowered);
    expect(JSON.parse(JSON.stringify(lowered))).toEqual(lowered);
  });
});

describe("lowerRecipeNative: initial values Yoga doesn't share with CSS", () => {
  it("runs flex containers in a row unless a rule sets the direction", () => {
    expect(rules(probe({ base: { display: "flex" } }))[0]).toEqual({ target: { slot: "root" }, when: {}, style: { flexDirection: "row" } });
    // A direction set only in some states still needs the row default for the others
    expect(rules(probe({ base: { display: "inline-flex", _vertical: { flexDirection: "column" } } }))[0]!.style).toEqual({ flexDirection: "row" });
    expect(rules(probe({ base: { display: "flex", flexDirection: "column" } })).map((r) => r.style.flexDirection)).not.toContain("row");
    expect(rules(probe({ base: { display: "block" } }))[0]!.style).not.toHaveProperty("flexDirection");
  });

  it("gives every transitioned property a starting value when nothing sets it unconditionally", () => {
    const recipe = probe({
      base: { opacity: "0.5", transition: [{ property: "transform", duration: "1ms" }, { property: "opacity", duration: "1ms" }] },
    });
    expect(rules(recipe)[0]).toEqual({ target: { slot: "root" }, when: {}, style: { transform: [] } });
  });
});

describe("lowerRecipeNative: property names", () => {
  it("renames background to backgroundColor, so a later backgroundColor still overrides it", () => {
    const lowered = rules(probe({ base: { background: "{color.muted}", _checked: { backgroundColor: "{color.primary}" } } }));
    expect(lowered.map((r) => r.style)).toEqual([{ backgroundColor: "{color.muted}" }, { backgroundColor: "{color.primary}" }]);
  });
});

describe("lowerRecipeNative: transition starting values", () => {
  const start = (property: string, rest: Record<string, unknown> = {}) =>
    rules(probe({ base: { ...rest, transition: [{ property, duration: "1ms" }] } }))[0]!.style;

  /** CSS initial values, written from the CSS specs rather than copied from the implementation */
  const SIDES = ["Top", "Right", "Bottom", "Left"];
  const BOX = [...SIDES, "Inline", "Block", "InlineStart", "InlineEnd", "BlockStart", "BlockEnd"];
  const CSS_INITIAL: Record<string, unknown> = {
    transform: [],
    opacity: "1",
    backgroundColor: "transparent",
    outlineOffset: "0",
    borderColor: "currentColor",
    ...Object.fromEntries(SIDES.map((s) => [`border${s}Color`, "currentColor"])),
    borderWidth: "0",
    ...Object.fromEntries([...SIDES, "InlineStart", "InlineEnd"].map((s) => [`border${s}Width`, "0"])),
    borderRadius: "0",
    ...Object.fromEntries(["TopLeft", "TopRight", "BottomLeft", "BottomRight"].map((c) => [`border${c}Radius`, "0"])),
    ...Object.fromEntries(["padding", "margin"].flatMap((p) => [[p, "0"], ...BOX.map((s) => [`${p}${s}`, "0"])])),
    gap: "0",
    rowGap: "0",
    columnGap: "0",
    minWidth: "0",
    minHeight: "0",
    ...Object.fromEntries(
      ["width", "height", "flexBasis", "top", "right", "bottom", "left", "inset", "insetInline", "insetInlineStart", "insetInlineEnd", "insetBlock"].map(
        (p) => [p, "auto"],
      ),
    ),
    maxWidth: "none",
    maxHeight: "none",
  };

  it("knows exactly the properties the reference table lists", () => {
    expect(Object.keys(TRANSITION_INITIAL).sort()).toEqual(Object.keys(CSS_INITIAL).sort());
  });

  it.each(Object.entries(CSS_INITIAL))("starts %s at its CSS initial value %j", (property, value) => {
    expect(start(property)).toEqual({ [property]: value });
  });

  it("names background's starting value backgroundColor, like the property itself", () => {
    const lowered = rules(probe({ base: { _open: { background: "{color.primary}" }, transition: [{ property: "background", duration: "1ms" }] } }));
    expect(lowered[0]!.style).toEqual({ backgroundColor: "transparent" });
    expect(lowered.find((r) => r.style.transition)!.style.transition).toEqual([{ property: "backgroundColor", duration: "1ms" }]);
  });

  it("leaves inherited text alone: it comes from the parent, not an initial value", () => {
    expect(rules(probe({ base: { transition: [{ property: "color", duration: "1ms" }] } })).map((r) => r.style)).not.toContainEqual(
      expect.objectContaining({ color: expect.anything() }),
    );
  });

  it("skips a property the base already sets", () => {
    expect(start("width", { width: "2rem" })).not.toHaveProperty("width", "auto");
  });
});

describe("lowerRecipeNative: values as native reads them", () => {
  it("drops the whitespace CSS ignores, so the flex default and the resolver see the value", () => {
    const lowered = rules(probe({ base: { display: "flex ", opacity: " 0.5", transition: [{ property: "opacity", duration: " 1ms" }] } }));
    expect(lowered[0]!.style).toEqual({ flexDirection: "row" });
    expect(lowered[1]!.style).toEqual({ display: "flex", opacity: "0.5", transition: [{ property: "opacity", duration: "1ms" }] });
  });

  it.each([" 700", "0700", "700.0"])("writes the weight %j as React Native's string", (weight) => {
    expect(rules(probe({ base: { fontWeight: weight } }))[0]!.style).toEqual({ fontWeight: "700" });
  });
});

describe("lowerRecipeNative: output", () => {
  it("lists the declared variants and only the keyframes it uses", () => {
    const recipe = probe({
      base: { animation: [{ keyframes: "spin", duration: "1ms" }] },
      variants: { size: { sm: {}, md: {} } },
      defaultVariants: { size: "md" },
    });
    const lowered = lowerRecipeNative(recipe);
    expect(lowered.variants).toEqual({ size: ["sm", "md"] });
    expect(lowered.defaultVariants).toEqual({ size: "md" });
    expect(lowered.keyframes).toEqual({ spin: NATIVE_KEYFRAMES.spin });
  });
});

describe("specificity", () => {
  it.each([
    [".a", [0, 1, 0]],
    [".a[data-size=\"sm\"]", [0, 2, 0]],
    [".a:is(:checked,[aria-checked=\"true\"]) .b", [0, 3, 0]],
    [".a:hover:enabled:not([aria-disabled=\"true\"])", [0, 4, 0]],
    [".a:where(.b, .c)", [0, 1, 0]],
    [".a:is(.b, #c)", [1, 1, 0]],
    [".a::placeholder", [0, 1, 1]],
    [".a [data-part=\"icon\"]", [0, 2, 0]],
    [".a:nth-child(even)", [0, 2, 0]],
    ["div.a", [0, 1, 1]],
  ])("%s -> %j", (selector, expected) => {
    expect(specificity(selector)).toEqual(expected);
  });

  it("throws on selector shapes it doesn't know, rather than guess", () => {
    expect(() => specificity(".a:host-context(.b)")).toThrow(/Unsupported pseudo-class/);
    expect(() => specificity(".a + .b")).toThrow(/Can't read selector/);
  });
});
