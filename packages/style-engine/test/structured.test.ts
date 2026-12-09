import { describe, expect, it } from "vitest";

import { compileRecipeCss, defineRecipe, serializeStructured, type Recipe } from "../src/recipe";

/**
 * ADR-0001 D2 / R6: a structured value serializes back to exactly the
 * format-1 string of the same declaration, so web output doesn't change.
 * The expected strings are copied from shipped recipes.
 */
describe("serializeStructured", () => {
  it.each([
    [
      "transition (switch thumb)",
      "transition",
      [{ property: "transform", duration: "{duration.fast}", easing: "{easing.standard}" }],
      "transform {duration.fast} {easing.standard}",
    ],
    [
      "transition, several properties, camelCase → kebab",
      "transition",
      [
        { property: "backgroundColor", duration: "{duration.fast}", easing: "{easing.standard}" },
        { property: "borderColor", duration: "{duration.fast}", easing: "{easing.standard}", delay: "50ms" },
      ],
      "background-color {duration.fast} {easing.standard}, border-color {duration.fast} {easing.standard} 50ms",
    ],
    [
      "transition with a literal bezier",
      "transition",
      [{ property: "opacity", duration: "200ms", easing: [0.2, 0, 0, 1] }],
      "opacity 200ms cubic-bezier(0.2, 0, 0, 1)",
    ],
    [
      "animation (spinner)",
      "animation",
      [{ keyframes: "spin", duration: "700ms", easing: "linear", iterations: "infinite" }],
      "prism-spin 700ms linear infinite",
    ],
    [
      "animation with every field",
      "animation",
      [
        {
          keyframes: "fade-in",
          duration: "{duration.normal}",
          easing: "{easing.standard}",
          delay: "100ms",
          iterations: 1,
          direction: "normal",
          fill: "both",
        },
      ],
      "prism-fade-in {duration.normal} {easing.standard} 100ms 1 normal both",
    ],
    [
      "outline (focus ring)",
      "outline",
      { width: "{focus.ring-width}", style: "solid", color: "{color.ring}" },
      "{focus.ring-width} solid {color.ring}",
    ],
    [
      "box-shadow layers",
      "boxShadow",
      [
        { x: "0", y: "1px", blur: "2px", spread: "0", color: "rgb(0 0 0 / 0.05)" },
        { x: "0", y: "4px", blur: "6px", spread: "-1px", color: "#0000001a" },
      ],
      "0 1px 2px 0 rgb(0 0 0 / 0.05), 0 4px 6px -1px #0000001a",
    ],
    [
      "box-shadow layer without spread",
      "boxShadow",
      [{ x: "0", y: "1px", blur: "2px", color: "{color.border}" }],
      "0 1px 2px {color.border}",
    ],
    [
      "transform ops",
      "transform",
      [{ translateX: "0.875rem" }, { scale: 0.95 }, { rotate: "45deg" }],
      "translateX(0.875rem) scale(0.95) rotate(45deg)",
    ],
  ])("%s", (_name, property, value, expected) => {
    expect(serializeStructured(property, value)).toBe(expected);
  });

  it.each([
    ["color", [{ property: "opacity" }], /"color" takes a string/],
    ["transition", [{ property: "opacity" }], /transition\[0\]\.duration/],
    ["transition", { property: "opacity", duration: "1s" }, /transition must be an array/],
    ["animation", [{ duration: "1s" }], /animation\[0\]\.keyframes/],
    ["outline", { width: "1px", color: "red" }, /outline\.style/],
    ["boxShadow", [{ x: "0", y: "1px", color: "red" }], /boxShadow\[0\]\.blur/],
    ["transform", [{ skewX: "10deg" }], /transform\[0\]: unknown operation "skewX"/],
    ["transform", [{ translateX: "1px", scale: 2 }], /transform\[0\] must have exactly one operation/],
  ])("rejects malformed %s values", (property, value, message) => {
    expect(() => serializeStructured(property, value)).toThrow(message);
  });
});

describe("structured values in recipes", () => {
  it("compile to the same CSS as their format-1 strings", () => {
    const structured = defineRecipe({
      name: "probe",
      format: 2,
      base: {
        transition: [
          { property: "transform", duration: "{duration.fast}", easing: "{easing.standard}" },
        ],
        _focusVisible: {
          outline: { width: "{focus.ring-width}", style: "solid", color: "{color.ring}" },
        },
        _checked: { transform: [{ translateX: "1.25rem" }] },
      },
    } as Recipe);
    const strings = defineRecipe({
      name: "probe",
      base: {
        transition: "transform {duration.fast} {easing.standard}",
        _focusVisible: { outline: "{focus.ring-width} solid {color.ring}" },
        _checked: { transform: "translateX(1.25rem)" },
      },
    });
    expect(compileRecipeCss(structured).css).toBe(compileRecipeCss(strings).css);
    expect(compileRecipeCss(structured).tokens).toEqual(compileRecipeCss(strings).tokens);
  });
});
