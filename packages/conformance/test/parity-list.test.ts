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

/** Source without comments, so a comment can't satisfy a check */
const code = (file: string) => readFileSync(join(import.meta.dirname, file), "utf8").replace(/\/\*[\s\S]*?\*\/|\/\/.*$/gm, "");

/** The checks a direct parity test (or the shared runner) must contain */
function expectDirectForm(source: string, file: string) {
  expect(source, file).toMatch(/it\("[^"]*negative control/);
  expect(source, file).toMatch(/\bresolveRecipe\(/);
  expect(source, file).toMatch(/\bmeasure\(/);
  expect(source, file).toMatch(/expect\(mismatches\)\.toEqual\(\[\]\)/);
}

it("every parity test really runs the native resolver against the browser", () => {
  for (const file of readdirSync(import.meta.dirname).filter((f) => f.endsWith(".parity.test.ts"))) {
    const source = code(file);
    // A skipped, focused or inverted test would mark a component ready without checking it
    expect(source, file).not.toMatch(/\.(skip|only|todo|skipIf|runIf|fails|concurrent)\b|\bx(it|describe|test)\(/);
    // Each one proves its comparison can fail: written out, or through the
    // shared runner (component.ts), which must then get a negative control
    if (/\bdescribeParity\(/.test(source)) {
      expect(source, file).toMatch(/\bnegative:\s*\{[\s\S]*\bwrong:[\s\S]*\bexpected:/);
      expect(source, file).toMatch(/\bcompared:\s*[1-9]/);
    } else {
      expectDirectForm(source, file);
    }
  }
});

it("the shared parity runner runs the resolver against the browser, with its negative control", () => {
  const source = code("component.ts");
  expect(source).not.toMatch(/\.(skip|only|todo|skipIf|runIf|fails|concurrent)\b|\bx(it|describe|test)\(/);
  expectDirectForm(source, "component.ts");
});
