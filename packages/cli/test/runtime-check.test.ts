import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import os from "node:os";
import path from "node:path";
import { afterEach, describe, expect, it } from "vitest";

import { runtimePackages } from "../src/commands/init";
import { outdatedRuntimePackages } from "../src/commands/runtime-check";

/** The workspace version the templates in this build were written against. */
const workspaceVersion = (dir: string): string =>
  JSON.parse(readFileSync(path.resolve(import.meta.dirname, `../../${dir}/package.json`), "utf8")).version;

const floors = {
  "@defied/prism-tokens": workspaceVersion("tokens"),
  "@defied/prism-core": workspaceVersion("core"),
  "@defied/prism-react": workspaceVersion("react"),
  "@defied/prism-vue": workspaceVersion("vue"),
};

const dirs: string[] = [];
const project = (installed: Record<string, string>) => {
  const dir = mkdtempSync(path.join(os.tmpdir(), "prism-runtime-"));
  dirs.push(dir);
  writeFileSync(path.join(dir, "package.json"), "{}");
  for (const [name, version] of Object.entries(installed)) {
    const pkg = path.join(dir, "node_modules", name);
    mkdirSync(pkg, { recursive: true });
    writeFileSync(path.join(pkg, "package.json"), JSON.stringify({ name, version }));
  }
  return dir;
};
afterEach(() => {
  for (const dir of dirs.splice(0)) rmSync(dir, { recursive: true, force: true });
});

describe("runtimePackages", () => {
  it("pins each runtime package to at least the version the templates were built against", () => {
    expect(runtimePackages("react")).toEqual([
      `@defied/prism-tokens@^${floors["@defied/prism-tokens"]}`,
      `@defied/prism-react@^${floors["@defied/prism-react"]}`,
      `@defied/prism-core@^${floors["@defied/prism-core"]}`,
    ]);
    expect(runtimePackages("vue")).toContain(`@defied/prism-vue@^${floors["@defied/prism-vue"]}`);
  });
});

describe("outdatedRuntimePackages", () => {
  it("is empty when every runtime package meets its floor", async () => {
    const cwd = project({
      "@defied/prism-tokens": floors["@defied/prism-tokens"],
      "@defied/prism-core": floors["@defied/prism-core"],
      "@defied/prism-react": floors["@defied/prism-react"],
    });
    expect(await outdatedRuntimePackages("react", cwd)).toEqual([]);
  });

  it("reports packages older than the templates need, and missing ones", async () => {
    // The incident: tokens 0.2.0 without primary-subtle, core without measureCollapse
    const cwd = project({
      "@defied/prism-tokens": "0.0.1",
      "@defied/prism-react": floors["@defied/prism-react"],
    });
    expect(await outdatedRuntimePackages("react", cwd)).toEqual([
      { name: "@defied/prism-tokens", installed: "0.0.1", required: floors["@defied/prism-tokens"] },
      { name: "@defied/prism-core", installed: null, required: floors["@defied/prism-core"] },
    ]);
  });

  it("finds packages hoisted to a parent node_modules, as Node resolves them", async () => {
    const workspaceRoot = project({
      "@defied/prism-tokens": floors["@defied/prism-tokens"],
      "@defied/prism-core": floors["@defied/prism-core"],
      "@defied/prism-react": floors["@defied/prism-react"],
    });
    const app = path.join(workspaceRoot, "apps", "web");
    mkdirSync(app, { recursive: true });
    expect(await outdatedRuntimePackages("react", app)).toEqual([]);
  });

  it("compares versions numerically, not as strings", async () => {
    const [major, minor] = floors["@defied/prism-core"].split(".").map(Number);
    const cwd = project({
      "@defied/prism-tokens": floors["@defied/prism-tokens"],
      "@defied/prism-core": `${major}.${minor! + 1}.0`,
      "@defied/prism-react": `${major! + 10}.0.0`,
    });
    expect(await outdatedRuntimePackages("react", cwd)).toEqual([]);
  });
});
