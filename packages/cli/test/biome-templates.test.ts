/**
 * Generated React components land in consumers' projects, so they must pass
 * Biome's recommended rules (plus exhaustive hook dependencies) as-is.
 */
import { execFileSync } from "node:child_process";
import { mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import os from "node:os";
import path from "node:path";
import { afterAll, describe, expect, it } from "vitest";

const componentsDir = path.resolve(__dirname, "../../core/components");
const biomeBin = path.resolve(
  __dirname,
  "../node_modules/@biomejs/biome/bin/biome",
);

const BIOME_CONFIG = {
  linter: {
    enabled: true,
    rules: {
      preset: "recommended",
      correctness: { useExhaustiveDependencies: "error" },
    },
  },
  formatter: { enabled: false },
  assist: { enabled: false },
};

function reactTemplates(): { name: string; source: string }[] {
  return readdirSync(componentsDir, { withFileTypes: true })
    .filter((entry) => entry.isDirectory())
    .flatMap((entry) =>
      ["react", "react-native"].flatMap((framework) => {
        const dir = path.join(componentsDir, entry.name, "templates", framework);
        let files: string[] = [];
        try {
          files = readdirSync(dir).filter((file) => file.endsWith(".tsx"));
        } catch {
          return [];
        }
        return files.map((file) => ({
          name: `${entry.name}-${framework}-${file}`,
          source: readFileSync(path.join(dir, file), "utf8"),
        }));
      }),
    );
}

const workDir = mkdtempSync(path.join(os.tmpdir(), "prism-biome-"));
afterAll(() => rmSync(workDir, { recursive: true, force: true }));

describe("React and React Native templates pass Biome", () => {
  it("has no errors or warnings", () => {
    const templates = reactTemplates();
    expect(templates.length).toBeGreaterThan(0);
    writeFileSync(path.join(workDir, "biome.json"), JSON.stringify(BIOME_CONFIG));
    for (const { name, source } of templates) {
      writeFileSync(
        path.join(workDir, name),
        source.split("{{STYLE_SLOTS}}").join("{} as StyleSlots"),
      );
    }

    let output = "";
    try {
      output = execFileSync(
        process.execPath,
        [biomeBin, "lint", "--max-diagnostics=none", "--error-on-warnings", "."],
        { cwd: workDir, encoding: "utf8", stdio: "pipe" },
      );
    } catch (error) {
      const failure = error as { stdout?: string; stderr?: string };
      output = `${failure.stdout ?? ""}${failure.stderr ?? ""}`;
      expect.fail(`Biome diagnostics in generated templates:\n${output}`);
    }
    expect(output).not.toMatch(/Found \d+ (error|warning)/);
  });
});
