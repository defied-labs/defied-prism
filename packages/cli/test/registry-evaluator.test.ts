import { describe, expect, it } from "vitest";
import { ManifestValidator } from "../src/registry/ManifestValidator";
import { RecipeValidator } from "../src/registry/RecipeValidator";

describe("Registry Architecture: ManifestValidator & RecipeValidator", () => {
  describe("ManifestValidator", () => {
    it("validates well-formed component manifest", () => {
      const valid = {
        metadata: { name: "button" },
        compatibility: { frameworks: [{ framework: "react" }] },
      };
      expect(ManifestValidator.validate(valid, "button")).toBeDefined();
    });

    it("rejects non-object or missing metadata", () => {
      expect(() => ManifestValidator.validate(null, "button")).toThrow(
        /Malformed manifest/,
      );
      expect(() => ManifestValidator.validate({}, "button")).toThrow(
        /missing "metadata"/,
      );
    });

    it("rejects component name mismatch", () => {
      const valid = {
        metadata: { name: "input" },
        compatibility: { frameworks: [] },
      };
      expect(() => ManifestValidator.validate(valid, "button")).toThrow(
        /name mismatch/,
      );
    });

    const withMetadata = (metadata: Record<string, unknown>) => ({
      metadata: { name: "button", ...metadata },
      compatibility: { frameworks: [] },
    });

    it("accepts metadata.since as a release version, or no since (unreleased)", () => {
      for (const since of ["0.1.0", "1.12.3", "2.0.0-beta.1"]) {
        expect(ManifestValidator.validate(withMetadata({ since }), "button").metadata.since).toBe(since);
      }
      expect(ManifestValidator.validate(withMetadata({}), "button").metadata.since).toBeUndefined();
    });

    it("rejects a malformed metadata.since", () => {
      for (const since of ["", "0.1", "v0.1.0", "latest", 1]) {
        expect(() => ManifestValidator.validate(withMetadata({ since }), "button")).toThrow(
          /"metadata.since" must be a release version/,
        );
      }
    });

    describe("portability", () => {
      const withPortability = (portability: unknown) => ({ ...withMetadata({}), portability });
      const undecided = { slot: "root", origin: "base", path: "", property: "cursor", reason: "web-only property" };

      it("accepts a computed portability, or none (older registries)", () => {
        for (const portability of [
          { native: "ready", undecided: [], webOnly: {} },
          { native: "unverified", undecided: [], webOnly: {} },
          { native: "blocked", undecided: [undecided], webOnly: { root: ["cursor"] } },
        ]) {
          expect(ManifestValidator.validate(withPortability(portability), "button").portability).toEqual(portability);
        }
        expect(ManifestValidator.validate(withMetadata({}), "button").portability).toBeUndefined();
      });

      it.each([
        ["ready", /expected an object/],
        [{ native: "yes", undecided: [], webOnly: {} }, /"native" must be/],
        [{ native: "ready", undecided: "x", webOnly: {} }, /"undecided" must be an array/],
        [{ native: "blocked", undecided: [{ slot: "root" }], webOnly: {} }, /every "undecided" entry/],
        [{ native: "ready", undecided: [undecided], webOnly: {} }, /exactly when something is undecided/],
        [{ native: "unverified", undecided: [undecided], webOnly: {} }, /exactly when something is undecided/],
        [{ native: "blocked", undecided: [], webOnly: {} }, /exactly when something is undecided/],
        [{ native: "ready", undecided: [], webOnly: { root: "cursor" } }, /"webOnly" must map/],
        [{ native: "ready", undecided: [], webOnly: [] }, /"webOnly" must map/],
      ])("rejects malformed portability %j", (portability, message) => {
        expect(() => ManifestValidator.validate(withPortability(portability), "button")).toThrow(message);
      });
    });

    it("still accepts manifests from older registries that carry metadata.version", () => {
      expect(ManifestValidator.validate(withMetadata({ version: "0.1.0" }), "button")).toBeDefined();
    });
  });

  describe("RecipeValidator", () => {
    it("accepts a well-formed recipe", () => {
      const recipe = RecipeValidator.parse(
        JSON.stringify({ name: "ok", base: { color: "{color.fg}" }, variants: { size: { sm: {} } } }),
        "ok",
      );
      expect(recipe.name).toBe("ok");
    });

    it("rejects invalid JSON", () => {
      expect(() => RecipeValidator.parse("export default {}", "bad")).toThrow(
        /Failed to parse recipe.json/,
      );
    });

    it("rejects recipes missing a base object", () => {
      expect(() => RecipeValidator.validate({ name: "x" }, "bad")).toThrow(
        /missing a "base" object/,
      );
    });

    it("rejects recipes that reference unknown tokens", () => {
      expect(() =>
        RecipeValidator.validate({ name: "x", base: { color: "{color.nope}" } }, "bad"),
      ).toThrow(/invalid recipe: .*Unknown design token/);
    });

    it("refuses a newer format with the update message, before any other check", () => {
      const newer = { name: "badge", format: 3, compoundVariants: [] };
      expect(() => RecipeValidator.parse(JSON.stringify(newer), "badge")).toThrow(
        /^\[prism\] Component "badge" can't be installed: Recipe "badge" is format 3, but this version reads recipe formats 1 to 2\. Update @defied\/prism-cli to install it\.$/,
      );
    });

    it("refuses a malformed format", () => {
      expect(() => RecipeValidator.validate({ name: "badge", format: "2", base: {} }, "badge")).toThrow(
        /Component "badge" can't be installed: Recipe "badge" has a malformed format "2"/,
      );
    });

    it("refuses a recipe from a newer format instead of dropping what it doesn't know", () => {
      const newer = {
        name: "badge",
        format: 2,
        base: { color: "{color.fg}" },
        variants: { status: { info: {} }, variant: { solid: {} } },
        compoundVariants: [{ when: { status: "info", variant: "solid" }, styles: { background: "{color.info-solid}" } }],
      };
      expect(() => RecipeValidator.parse(JSON.stringify(newer), "badge")).toThrow(
        /Component "badge" has an invalid recipe: .*"compoundVariants", which this version doesn't understand/,
      );
    });
  });
});
