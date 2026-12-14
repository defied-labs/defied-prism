import { readdirSync, readFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

import Ajv2020 from "ajv/dist/2020";
import { describe, expect, it } from "vitest";

import packageJson from "../package.json" with { type: "json" };

/**
 * The published JSON Schema (`@defied/prism-core/recipe.schema.json`), read
 * from disk as consumers get it and run through an independent validator.
 */
const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const schema = JSON.parse(readFileSync(path.join(root, "recipe.schema.json"), "utf8"));
const validate = new Ajv2020({ strict: true, allErrors: true }).compile(schema);

const shipped = readdirSync(path.join(root, "components"), { withFileTypes: true })
  .filter((entry) => entry.isDirectory())
  .map((entry) => entry.name);

const read = (name: string) => JSON.parse(readFileSync(path.join(root, "components", name, "recipe.json"), "utf8"));

describe("recipe.schema.json", () => {
  it("covers every shipped component", () => {
    expect(shipped.length).toBe(48);
  });

  it.each(shipped)("validates the shipped %s recipe", (name) => {
    expect(validate(read(name)), JSON.stringify(validate.errors)).toBe(true);
  });

  it("refuses a format-3 recipe", () => {
    expect(validate({ ...read("button"), format: 3 })).toBe(false);
    expect(validate.errors?.[0]?.instancePath).toBe("/format");
  });

  it("refuses a top-level key it doesn't know", () => {
    expect(validate({ ...read("badge"), compoundVariants: [] })).toBe(false);
    expect(validate.errors).toContainEqual(
      expect.objectContaining({ keyword: "additionalProperties", params: { additionalProperty: "compoundVariants" } }),
    );
  });

  it("refuses a recipe without base, a malformed format and a malformed structured value", () => {
    expect(validate({ name: "probe" })).toBe(false);
    expect(validate({ name: "probe", format: 1.5, base: {} })).toBe(false);
    expect(validate({ name: "probe", format: 2, base: { transition: [{ property: "color" }] } })).toBe(false);
    expect(validate({ name: "probe", format: 2, base: { transition: [{ property: "color", duration: "1ms", easing: [0, 0, 1] }] } })).toBe(false);
    expect(validate({ name: "probe", format: 2, base: { transition: [{ property: "color", duration: "1ms", easing: [0, 0, 1, 1] }] } })).toBe(true);
  });

  it("is published: in files and exports, in the workspace and on npm", () => {
    expect(packageJson.files).toContain("recipe.schema.json");
    expect(packageJson.exports["./recipe.schema.json"]).toBe("./recipe.schema.json");
    expect(packageJson.publishConfig.exports["./recipe.schema.json"]).toBe("./recipe.schema.json");
  });
});
