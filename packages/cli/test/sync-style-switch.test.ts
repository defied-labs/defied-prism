/**
 * `prism sync --style <target>`: the stylesheets the previous target
 * generated are removed and listed; files Prism didn't generate, and those of
 * a component that failed to sync, stay.
 */
import { existsSync, promises as fs } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";

import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { addCommand } from "../src/commands/add";
import { syncCommand } from "../src/commands/sync";
import type { Styling, WebFramework } from "../src/config/types";
import { registryPath } from "./support/generated";

// See react-native.test.ts: a timed-out test would write into the package
vi.setConfig({ testTimeout: 60_000 });

const UI = "src/components/ui";

let dir: string;
let previousCwd: string;
const logs: string[] = [];

beforeEach(async () => {
  dir = await fs.mkdtemp(path.join(tmpdir(), "prism-sync-style-"));
  previousCwd = process.cwd();
  process.chdir(dir);
  logs.length = 0;
  for (const method of ["log", "warn", "error"] as const) {
    vi.spyOn(console, method).mockImplementation((...args) => void logs.push(args.join(" ")));
  }
});

afterEach(async () => {
  vi.restoreAllMocks();
  process.exitCode = undefined;
  process.chdir(previousCwd);
  await fs.rm(dir, { recursive: true, force: true });
});

const output = () => logs.join("\n");
const file = (name: string) => path.join(dir, UI, name);
const exists = (name: string) => existsSync(file(name));

const readConfig = async () => JSON.parse(await fs.readFile(path.join(dir, "prism.json"), "utf8"));

/** A registry in the project holding copies of `names`, to modify. */
async function copyRegistry(names: string[]): Promise<string> {
  const registry = path.join(dir, "registry");
  for (const name of names) {
    await fs.cp(path.join(registryPath, "components", name), path.join(registry, "components", name), { recursive: true });
  }
  return registry;
}

async function project(framework: WebFramework, styling: Styling, components: string[], registry?: string) {
  await fs.writeFile(
    path.join(dir, "prism.json"),
    JSON.stringify({ framework, styling, componentsPath: UI, components: [], registryPath: registry }),
  );
  await addCommand(components, { checkRuntime: false });
  logs.length = 0;
}

describe("prism sync --style removes the previous target's stylesheets", () => {
  it.each([
    { framework: "react", component: "button", from: "css-modules", to: "css", stale: "Button.module.css", fresh: "Button.css" },
    { framework: "react", component: "button", from: "css", to: "css-modules", stale: "Button.css", fresh: "Button.module.css" },
    { framework: "react", component: "button", from: "css", to: "tailwind", stale: "Button.css", fresh: "Button.tsx" },
    { framework: "vue", component: "button", from: "css-modules", to: "css", stale: "button/Button.module.css", fresh: "button/Button.css" },
    // Compound Vue components keep their styles in styles.ts, so the stylesheet is styles.module.css
    { framework: "vue", component: "dialog", from: "css-modules", to: "css", stale: "dialog/styles.module.css", fresh: "dialog/styles.css" },
  ] as const)("$framework $component: $from -> $to", async ({ framework, component, from, to, stale, fresh }) => {
    await project(framework, from, [component]);
    expect(exists(stale)).toBe(true);

    await syncCommand({ style: to });

    expect(exists(fresh)).toBe(true);
    expect(exists(stale)).toBe(false);
    expect(output()).toMatch(new RegExp(`Removed \\d+ stylesheets? generated for ${from}:`));
    expect(output()).toContain(`  ${UI}/${stale}`);
  });

  it("removes and lists the stylesheets of every component", async () => {
    await project("react", "css-modules", ["button", "badge"]);

    await syncCommand({ style: "css" });

    expect(exists("Button.module.css")).toBe(false);
    expect(exists("Badge.module.css")).toBe(false);
    expect(output()).toContain(
      `Removed 2 stylesheets generated for css-modules:\n  ${UI}/Button.module.css\n  ${UI}/Badge.module.css`,
    );
  });

  it("rewrites the component for Tailwind before its stylesheet goes", async () => {
    await project("react", "css", ["button"]);

    await syncCommand({ style: "tailwind" });

    const source = await fs.readFile(file("Button.tsx"), "utf8");
    expect(source).toContain("@defied/prism-core/tailwind");
    expect(source).not.toContain("Button.css");
    expect(exists("Button.css")).toBe(false);
  });

  it("reports a stylesheet it can't remove and carries on", async () => {
    await project("react", "css-modules", ["button", "badge"]);
    // A directory can't be removed as a file
    await fs.rm(file("Button.module.css"));
    await fs.mkdir(file("Button.module.css"));

    await syncCommand({ style: "css" });

    expect(output()).toContain(`⚠ Couldn't remove ${UI}/Button.module.css`);
    expect(exists("Badge.module.css")).toBe(false);
    expect(output()).toContain("Sync complete: 2 ok, 0 failed.");
  });

  it("removes a stylesheet that was edited by hand, and lists it", async () => {
    await project("react", "css-modules", ["button"]);
    await fs.appendFile(file("Button.module.css"), "\n.mine { color: red; }\n");

    await syncCommand({ style: "css" });

    expect(exists("Button.module.css")).toBe(false);
    expect(output()).toContain(`Removed 1 stylesheet generated for css-modules:\n  ${UI}/Button.module.css`);
  });

  it("recognizes the import after a formatter switched it to single quotes", async () => {
    await project("react", "css-modules", ["button"]);
    const source = await fs.readFile(file("Button.tsx"), "utf8");
    await fs.writeFile(file("Button.tsx"), source.replace('"./Button.module.css"', "'./Button.module.css'"));

    await syncCommand({ style: "css" });

    expect(exists("Button.module.css")).toBe(false);
  });
});

describe("prism sync --style keeps everything else", () => {
  it("keeps the user's own stylesheets next to the components", async () => {
    await project("react", "css-modules", ["button"]);
    for (const name of ["Mine.module.css", "Badge.module.css"]) await fs.writeFile(file(name), ".mine {}\n");

    await syncCommand({ style: "css" });

    expect(exists("Mine.module.css")).toBe(true);
    // Badge is a registry component, but it isn't installed here
    expect(exists("Badge.module.css")).toBe(true);
  });

  it("keeps a user's stylesheet that has a generated name the component never had", async () => {
    await project("react", "css-modules", []);
    // Generated for another target than the project's, so Prism wrote no stylesheet
    await addCommand(["button"], { style: "tailwind", checkRuntime: false });
    await fs.writeFile(file("Button.module.css"), ".mine {}\n");
    const source = await fs.readFile(file("Button.tsx"), "utf8");
    await fs.writeFile(file("Button.tsx"), source.replace(/^import /m, 'import mine from "./Button.module.css";\nimport '));

    await syncCommand({ style: "css" });

    expect(await fs.readFile(file("Button.module.css"), "utf8")).toBe(".mine {}\n");
    expect(output()).not.toContain("Removed");
  });

  it("keeps a user's stylesheet that has a generated name but isn't the component's import", async () => {
    await project("react", "css-modules", []);
    await addCommand(["button"], { style: "css", checkRuntime: false });
    await fs.writeFile(file("Button.module.css"), ".mine {}\n");

    await syncCommand({ style: "tailwind" });

    expect(await fs.readFile(file("Button.module.css"), "utf8")).toBe(".mine {}\n");
    expect(output()).not.toContain("Removed");
  });

  it("keeps the stylesheet of a component that failed to sync", async () => {
    const registry = await copyRegistry(["button", "badge"]);
    await project("react", "css-modules", ["button", "badge"], registry);
    await fs.writeFile(path.join(registry, "components/badge/recipe.json"), "not json");

    await syncCommand({ style: "css" });

    expect(process.exitCode).toBe(1);
    expect(exists("Badge.module.css")).toBe(true);
    expect(exists("Button.module.css")).toBe(false);
  });

  it.each([
    { styling: "css-modules", generated: "css", mine: "Button.module.css", statement: 'import mine from "./Button.module.css";' },
    { styling: "css-modules", generated: "css", mine: "Button.module.css", statement: 'import styles from "./Button.module.css";' },
    { styling: "css", generated: "css-modules", mine: "Button.css", statement: 'import "./Button.css";' },
  ] as const)("keeps a user's $mine imported as $statement by a component generated for $generated", async ({ styling, generated, mine, statement }) => {
    await project("react", styling, []);
    await addCommand(["button"], { style: generated, checkRuntime: false });
    await fs.writeFile(file(mine), ".mine {}\n");
    const source = await fs.readFile(file("Button.tsx"), "utf8");
    await fs.writeFile(file("Button.tsx"), source.replace(/^import /m, () => `${statement}\nimport `));

    await syncCommand({ style: "tailwind" });

    expect(await fs.readFile(file(mine), "utf8")).toBe(".mine {}\n");
    expect(output()).not.toContain("Removed");
  });

  it("keeps a stylesheet the registry ships as a file of the component", async () => {
    const registry = await copyRegistry(["button"]);
    const manifestPath = path.join(registry, "components/button/manifest.json");
    const manifest = JSON.parse(await fs.readFile(manifestPath, "utf8"));
    const react = manifest.compatibility.frameworks.find((f: { framework: string }) => f.framework === "react");
    react.files.push({ source: "extra.css", destination: "Button.css", type: "style", editable: true });
    await fs.writeFile(manifestPath, JSON.stringify(manifest));
    await fs.writeFile(path.join(registry, "components/button/extra.css"), ".extra {}\n");
    await project("react", "css", ["button"], registry);

    await syncCommand({ style: "css-modules" });

    expect(await fs.readFile(file("Button.css"), "utf8")).toBe(".extra {}\n");
  });

  it("keeps a user's stylesheet when sync adds the component of that name", async () => {
    await project("react", "css-modules", ["dialog"]);
    // The user's own Button, in a project where dialog didn't need Prism's yet
    const config = JSON.parse(await fs.readFile("prism.json", "utf8"));
    await fs.writeFile("prism.json", JSON.stringify({ ...config, components: ["dialog"] }));
    await fs.writeFile(file("Button.tsx"), 'import styles from "./Button.module.css";\n');
    await fs.writeFile(file("Button.module.css"), ".mine {}\n");

    await syncCommand({ style: "css" });

    expect(output()).toContain("✓ Added button");
    expect(exists("Dialog.module.css")).toBe(false);
    expect(await fs.readFile(file("Button.module.css"), "utf8")).toBe(".mine {}\n");
  });

  it("restores a component whose source was deleted, keeping its stylesheet", async () => {
    await project("react", "css-modules", ["button"]);
    await fs.rm(file("Button.tsx"));

    await syncCommand({ style: "css" });

    expect(process.exitCode).toBeUndefined();
    expect(exists("Button.tsx")).toBe(true);
    expect(exists("Button.module.css")).toBe(true);
  });

  it("removes nothing when the target doesn't change", async () => {
    await project("react", "css-modules", ["button"]);

    await syncCommand({});
    await syncCommand({ style: "css-modules" });

    expect(exists("Button.module.css")).toBe(true);
    expect(output()).not.toContain("Removed");
  });

  it("syncs a component whose stylesheet is already gone", async () => {
    await project("react", "css-modules", ["button"]);
    await fs.rm(file("Button.module.css"));

    await syncCommand({ style: "css" });

    expect(process.exitCode).toBeUndefined();
    expect(output()).not.toMatch(/Removed|Couldn't remove/);
  });
});

describe("prism sync --style saves the new styling once every component synced", () => {
  it("finishes the switch, cleanup included, when it's run again after a failure", async () => {
    const registry = await copyRegistry(["button", "badge"]);
    await project("react", "css-modules", ["button", "badge"], registry);
    const recipePath = path.join(registry, "components/badge/recipe.json");
    const recipe = await fs.readFile(recipePath, "utf8");
    await fs.writeFile(recipePath, "not json");

    await syncCommand({ style: "css" });

    expect((await readConfig()).styling).toBe("css-modules");
    expect(output()).not.toContain("Switched styling");
    expect(output()).toContain('prism.json still uses "css-modules". Run `prism sync --style css` again to finish switching.');

    await fs.writeFile(recipePath, recipe);
    await syncCommand({ style: "css" });

    expect((await readConfig()).styling).toBe("css");
    expect(output()).toContain("✓ Switched styling in prism.json: css-modules -> css");
    expect(exists("Badge.css")).toBe(true);
    expect(exists("Badge.module.css")).toBe(false);
  });

  it("removes each stylesheet as its component syncs, so an interrupted run can be finished", async () => {
    await project("react", "css-modules", ["button", "badge"]);
    vi.mocked(console.log).mockImplementation((message) => {
      if (String(message).includes("Synced button")) expect(exists("Button.module.css")).toBe(false);
      logs.push(String(message));
    });

    await syncCommand({ style: "css" });

    expect(output()).toContain("✓ Synced button (css)");
    expect(output()).toContain("2 ok, 0 failed");
  });

  it("keeps the components it added when it saves the styling", async () => {
    await project("react", "css-modules", ["dialog"]);
    await fs.writeFile("prism.json", JSON.stringify({ ...(await readConfig()), components: ["dialog"] }));

    await syncCommand({ style: "css" });

    const config = await readConfig();
    expect(config.styling).toBe("css");
    expect(config.components).toEqual(expect.arrayContaining(["dialog", "button"]));
  });

  it("switches a project without components", async () => {
    await project("react", "css-modules", []);

    await syncCommand({ style: "css" });

    expect((await readConfig()).styling).toBe("css");
  });
});
