import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { expect, it } from "vitest";

/**
 * parity.json marks components native-ready in the registry (build-registry),
 * so it must list exactly the components that have a parity test here.
 */
it("parity.json lists exactly the components with a parity test", () => {
  const listed = JSON.parse(readFileSync(join(import.meta.dirname, "../parity.json"), "utf8")).components as string[];
  const tested = readdirSync(import.meta.dirname)
    .filter((f) => f.endsWith(".parity.test.ts"))
    .map((f) => f.slice(0, -".parity.test.ts".length));
  expect([...listed].sort()).toEqual(tested.sort());
  expect(listed.length).toBeGreaterThan(0);
});

it("every parity test really runs the native resolver against the browser", () => {
  for (const file of readdirSync(import.meta.dirname).filter((f) => f.endsWith(".parity.test.ts"))) {
    // Comments can't satisfy the checks below
    const source = readFileSync(join(import.meta.dirname, file), "utf8").replace(/\/\*[\s\S]*?\*\/|\/\/.*$/gm, "");
    // A skipped, focused or inverted test would mark a component ready without checking it
    expect(source, file).not.toMatch(/\.(skip|only|todo|skipIf|runIf|fails|concurrent)\b|\bx(it|describe|test)\(/);
    // Each one proves its comparison can fail
    expect(source, file).toMatch(/it\("[^"]*negative control/);
    expect(source, file).toMatch(/\bresolveRecipe\(/);
    expect(source, file).toMatch(/\bmeasure\(/);
    expect(source, file).toMatch(/expect\(mismatches\)\.toEqual\(\[\]\)/);
  }
});
