/**
 * Generated React components land in consumers' projects, where the default
 * Next.js lint setup (eslint-config-next) runs eslint-plugin-react-hooks v7,
 * including the React Compiler rules (refs, immutability, set-state-in-effect).
 * This generates every registry component for every CSS target with the real
 * pipeline and lints the output with that rule set: no errors, no warnings.
 */
import { rmSync } from "node:fs";
import path from "node:path";
import tsParser from "@typescript-eslint/parser";
import { ESLint } from "eslint";
import reactHooks from "eslint-plugin-react-hooks";
import { afterAll, describe, expect, it } from "vitest";

import { regenerateComponent, resolveInstallOrder } from "../src/commands/add";
import { STYLINGS, componentsFor, generatedRoot, registryPath } from "./support/generated";

const root = path.join(generatedRoot, "eslint");

afterAll(() => rmSync(root, { recursive: true, force: true }));

async function generateAll(): Promise<void> {
  rmSync(root, { recursive: true, force: true });
  for (const styling of STYLINGS) {
    for (const name of componentsFor("react")) {
      for (const component of await resolveInstallOrder(name, registryPath)) {
        await regenerateComponent(component, {
          framework: "react",
          styling,
          registryPath,
          componentsPath: path.join(root, styling, name),
        });
      }
    }
  }
}

function linter(): ESLint {
  return new ESLint({
    cwd: root,
    overrideConfigFile: true,
    overrideConfig: [
      {
        files: ["**/*.ts", "**/*.tsx"],
        languageOptions: {
          parser: tsParser,
          parserOptions: { ecmaFeatures: { jsx: true }, sourceType: "module" },
        },
        // The plugin's own types lag ESLint 10's Plugin type; the runtime shape is right
        plugins: { "react-hooks": reactHooks as unknown as ESLint.Plugin },
        rules: reactHooks.configs["recommended-latest"].rules,
      },
    ],
  });
}

describe("generated React components pass eslint-plugin-react-hooks", () => {
  it("has no errors or warnings in any CSS target", { timeout: 180_000 }, async () => {
    expect(componentsFor("react").length).toBeGreaterThan(0);
    await generateAll();

    const results = await linter().lintFiles(["."]);
    expect(results.length).toBeGreaterThan(0);

    const problems = results.flatMap((result) =>
      result.messages.map(
        (message) =>
          `${path.relative(root, result.filePath)}:${message.line}:${message.column} ${message.ruleId ?? "parse"} ${message.message.split("\n")[0]}`,
      ),
    );
    expect(problems, problems.join("\n")).toEqual([]);
  });
});
