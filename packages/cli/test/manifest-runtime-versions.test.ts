import { readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";

import { ManifestValidator } from "../src/registry/ManifestValidator";
import { runtimeFloor } from "../src/runtime-versions";
import { registryPath, selectedComponents } from "./support/generated";

/**
 * Every Prism package a manifest names must be the range `prism init`
 * installs: ^<workspace version>, the same floor runtime-check enforces.
 * build-registry derives them; this fails if a manifest drifts.
 */
describe.each(selectedComponents)("manifest %s runtime ranges", (name) => {
  const manifest = ManifestValidator.validate(
    JSON.parse(readFileSync(path.join(registryPath, "components", name, "manifest.json"), "utf8")),
    name,
  );
  const prism = (entries: { package: string; version: string }[]) =>
    entries.filter((entry) => entry.package.startsWith("@defied/"));

  it("names each Prism package at ^<workspace version>", () => {
    const entries = [
      ...prism(manifest.dependencies),
      ...manifest.compatibility.frameworks.flatMap((target) => [
        ...prism(target.dependencies),
        ...prism([target.runtimeVersion]),
      ]),
    ];
    expect(entries.length).toBeGreaterThan(0);
    for (const entry of entries) {
      expect(entry.version, entry.package).toBe(`^${runtimeFloor(entry.package)}`);
    }
  });
});
