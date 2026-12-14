/**
 * `prism add` / `sync` / `init` / `theme` with the react-native framework
 * (ADR-0001 §10): refusals happen before anything is written, dependencies
 * included; the native recipe is injected; web behavior is untouched. The
 * generated Switch itself is type-checked and rendered by
 * packages/react-native/test/switch-template.test.tsx.
 */
import { existsSync, promises as fs } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";

import { lowerRecipeNative } from "@defied/prism-style-engine";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { addCommand, regenerateComponent } from "../src/commands/add";
import { detectProject, initCommand, nativeComponents } from "../src/commands/init";
import { syncCommand } from "../src/commands/sync";
import { themeCommand } from "../src/commands/theme";
import { validateConfig } from "../src/config/loadConfig";
import type { ComponentManifest } from "../src/registry/ComponentManifest";
import { checkNativeInstallable } from "../src/registry/native";
import { pascal, readRegistryComponent, registryPath } from "./support/generated";

// Several tests generate a few components each; under a parallel full-suite run
// they can pass the 5s default. A timed-out test keeps running after afterEach
// restores the cwd, and its relative prism.json write then lands in the package.
vi.setConfig({ testTimeout: 60_000 });

let dir: string;
let previous: string;
const logs: string[] = [];

beforeEach(async () => {
  dir = await fs.mkdtemp(path.join(tmpdir(), "prism-rn-"));
  previous = process.cwd();
  process.chdir(dir);
  logs.length = 0;
  for (const method of ["log", "warn", "error"] as const) {
    vi.spyOn(console, method).mockImplementation((...args) => void logs.push(args.join(" ")));
  }
});

afterEach(async () => {
  vi.restoreAllMocks();
  process.exitCode = undefined;
  process.chdir(previous);
  await fs.rm(dir, { recursive: true, force: true });
});

const components = () => path.join(dir, "src/components/ui");
const output = () => logs.join("\n");
const readConfig = async () => JSON.parse(await fs.readFile(path.join(dir, "prism.json"), "utf8"));
const writeConfig = (config: object) =>
  fs.writeFile(path.join(dir, "prism.json"), JSON.stringify({ componentsPath: "src/components/ui", ...config }));
const switchRecipe = () => lowerRecipeNative(readRegistryComponent("switch").recipe);

/** The object literal `prism add` injected for `const recipe: NativeRecipe = …;`. */
function injectedRecipe(source: string): unknown {
  const match = source.match(/const recipe: NativeRecipe = (\{[\s\S]*?\n\});/);
  if (!match?.[1]) throw new Error("no injected recipe");
  return JSON.parse(match[1]);
}

interface FixtureComponent {
  registryDependencies?: string[];
  native?: "ready" | "unverified";
}

/**
 * A registry with the real switch, card and box, plus components made from
 * switch (its template, written to their own file) with the given
 * dependencies and portability.
 */
async function fixtureRegistry(extra: Record<string, FixtureComponent>): Promise<string> {
  const registry = path.join(dir, "registry");
  for (const name of ["switch", "card", "box"]) {
    await fs.cp(path.join(registryPath, "components", name), path.join(registry, "components", name), { recursive: true });
  }
  const base = readRegistryComponent("switch").manifest;
  for (const [name, spec] of Object.entries(extra)) {
    const target = path.join(registry, "components", name);
    await fs.cp(path.join(registry, "components/switch"), target, { recursive: true });
    const manifest: ComponentManifest = {
      ...base,
      metadata: { ...base.metadata, name },
      registryDependencies: spec.registryDependencies,
      portability: { ...base.portability!, native: spec.native ?? "ready" },
      compatibility: {
        ...base.compatibility,
        frameworks: base.compatibility.frameworks.map((f) => ({
          ...f,
          files: f.files.map((file) => ({ ...file, destination: file.destination.replace("Switch", pascal(name)) })),
        })),
      },
    };
    await fs.writeFile(path.join(target, "manifest.json"), JSON.stringify(manifest));
  }
  return registry;
}

describe("prism add (react-native)", () => {
  beforeEach(() => writeConfig({ framework: "react-native", components: [] }));

  it("writes the RN template with the compiled native recipe and nothing web", async () => {
    await addCommand(["switch"], { checkRuntime: false });

    const source = await fs.readFile(path.join(components(), "Switch.tsx"), "utf8");
    expect(source).not.toContain("{{STYLE_SLOTS}}");
    expect(source).toContain('from "@defied/prism-react-native"');
    expect(source).not.toMatch(/tailwindSlots|\.css"/);
    expect(injectedRecipe(source)).toEqual(switchRecipe());
    // A Tailwind or CSS run would also write a stylesheet; native writes one file
    expect(await fs.readdir(components())).toEqual(["Switch.tsx"]);
    expect((await readConfig()).components).toEqual(["switch"]);
    expect(logs).toContain("✓ Added switch (react-native / native)");
    // No stylesheet nagging on native
    expect(output()).not.toContain("tokens.css");
  });

  it("adds button (native ready, gate 2) with its recipe, spinner keyframes included, and no warning", async () => {
    expect(readRegistryComponent("button").manifest.portability?.native).toBe("ready");
    await addCommand(["button"], { checkRuntime: false });

    const source = await fs.readFile(path.join(components(), "Button.tsx"), "utf8");
    const recipe = lowerRecipeNative(readRegistryComponent("button").recipe);
    expect(injectedRecipe(source)).toEqual(recipe);
    // Literals, not just the lowering's own output: a broken lowering must fail here too
    const injected = injectedRecipe(source) as unknown as typeof recipe;
    expect(injected.keyframes).toEqual({ spin: [{ offset: 1, transform: [{ rotate: "360deg" }] }] });
    const spinner = injected.rules.find((r) => r.target.part === "spinner")?.style;
    expect(spinner).toMatchObject({
      width: "1em",
      borderTopColor: "currentColor",
      borderRightColor: "transparent",
      animation: [{ keyframes: "spin", duration: "700ms", easing: "linear", iterations: "infinite" }],
    });
    expect(injected.rules).toContainEqual({
      target: { slot: "root" },
      when: { variants: { variant: "primary" }, root: ["hover"] },
      style: { backgroundColor: "{color.primary-hover}" },
    });
    expect(source).toContain('from "@defied/prism-core/components/button"');
    expect(await fs.readdir(components())).toEqual(["Button.tsx"]);
    expect(logs).toEqual(["✓ Added button (react-native / native)"]);
  });

  it("refuses a blocked component, lists what blocks it, and writes nothing", async () => {
    expect(readRegistryComponent("card").manifest.portability?.native).toBe("blocked");
    const error = await addCommand(["card"], { checkRuntime: false }).catch((e: Error) => e);
    expect(error).toBeInstanceOf(Error);
    expect((error as Error).message).toMatch(/"card" isn't available for React Native yet/);
    expect((error as Error).message).toContain("link › base: textDecoration (web-only property)");
    expect(existsSync(components())).toBe(false);
    expect((await readConfig()).components).toEqual([]);
  });

  it("reports every refused component at once", async () => {
    await expect(addCommand(["card", "box", "switch"], { checkRuntime: false })).rejects.toThrow(
      /"card" isn't available[\s\S]*"box" is portable but has no React Native template yet/,
    );
    expect(existsSync(components())).toBe(false);
  });

  it("refuses a portable component without an RN template", async () => {
    // Verified ready by its parity test, but no template renders it natively yet
    expect(readRegistryComponent("box").manifest.portability?.native).toBe("ready");
    await expect(addCommand(["box"], { checkRuntime: false })).rejects.toThrow(
      '"box" is portable but has no React Native template yet',
    );
    expect(existsSync(components())).toBe(false);
  });

  it("rejects --style, which only applies to the web", async () => {
    await expect(addCommand(["switch"], { style: "tailwind", checkRuntime: false })).rejects.toThrow(
      /--style doesn't apply to React Native/,
    );
    expect(existsSync(components())).toBe(false);
  });

  it("checks every dependency before writing the first one", async () => {
    const registry = await fixtureRegistry({ row: { registryDependencies: ["switch", "card"] } });

    await expect(addCommand(["row"], { registry, checkRuntime: false })).rejects.toThrow(/"card" isn't available/);
    expect(existsSync(components())).toBe(false);
    expect((await readConfig()).components).toEqual([]);
  });

  it("refuses a recipe from a newer format, writing nothing, instead of installing it without what it doesn't know", async () => {
    const registry = await fixtureRegistry({ toggle: { registryDependencies: ["switch"] } });
    const recipePath = path.join(registry, "components/toggle/recipe.json");
    const recipe = JSON.parse(await fs.readFile(recipePath, "utf8"));
    const compound = { when: { size: "sm" }, styles: { opacity: "0.5" } };
    await fs.writeFile(recipePath, JSON.stringify({ ...recipe, compoundVariants: [compound] }));

    await expect(addCommand(["toggle"], { registry, checkRuntime: false })).rejects.toThrow(
      /"compoundVariants", which this version doesn't understand/,
    );
    await expect(fs.readdir(components())).rejects.toThrow(/ENOENT/);
    expect((await readConfig()).components).toEqual([]);
  });

  it("refuses a recipe from a newer format with the update message, writing nothing", async () => {
    const registry = await fixtureRegistry({ toggle: { registryDependencies: ["switch"] } });
    const recipePath = path.join(registry, "components/toggle/recipe.json");
    const recipe = JSON.parse(await fs.readFile(recipePath, "utf8"));
    const compound = { when: { size: "sm" }, styles: { opacity: "0.5" } };
    await fs.writeFile(recipePath, JSON.stringify({ ...recipe, format: 3, compoundVariants: [compound] }));

    const refusal = addCommand(["toggle"], { registry, checkRuntime: false });
    await expect(refusal).rejects.toThrow(
      /Component "toggle" can't be installed: Recipe "switch" is format 3, but this version reads recipe formats 1 to 2\. Update @defied\/prism-cli to install it\./,
    );
    await expect(refusal).rejects.not.toThrow(/doesn't understand/);
    await expect(fs.readdir(components())).rejects.toThrow(/ENOENT/);
    expect((await readConfig()).components).toEqual([]);
  });

  it("installs dependencies first and warns about an unverified component", async () => {
    const registry = await fixtureRegistry({ toggle: { registryDependencies: ["switch"], native: "unverified" } });

    await addCommand(["toggle"], { registry, checkRuntime: false });

    expect(logs).toEqual([
      '⚠ "toggle" has no web/native parity test yet: its native styles aren\'t verified against the browser.',
      "✓ Added switch (required by toggle)",
      "✓ Added toggle (react-native / native)",
    ]);
    expect((await fs.readdir(components())).sort()).toEqual(["Switch.tsx", "Toggle.tsx"]);
    expect((await readConfig()).components).toEqual(["switch", "toggle"]);
  });

  it("credits a shared dependency to the first component that needs it", async () => {
    const registry = await fixtureRegistry({
      toggle: { registryDependencies: ["switch"] },
      chip: { registryDependencies: ["switch"] },
    });

    await addCommand(["toggle", "chip"], { registry, checkRuntime: false });

    expect(logs).toEqual([
      "✓ Added switch (required by toggle)",
      "✓ Added toggle (react-native / native)",
      "✓ Added chip (react-native / native)",
    ]);
  });

  it("refuses at generation too, for callers that skip the preflight", async () => {
    await expect(
      regenerateComponent("card", {
        framework: "react-native",
        styling: "native",
        registryPath,
        componentsPath: components(),
      }),
    ).rejects.toThrow(/"card" isn't available for React Native yet/);
    expect(existsSync(components())).toBe(false);
  });

  it("keeps an installed dependency without checking it, since nothing rewrites it", async () => {
    // box can't be generated for RN, but the project already has its own box
    const registry = await fixtureRegistry({ panel: { registryDependencies: ["box"] } });
    await writeConfig({ framework: "react-native", components: ["box"] });

    await addCommand(["panel"], { registry, checkRuntime: false });

    expect(output()).toContain("• Kept your existing box (required by panel)");
    expect(await fs.readdir(components())).toEqual(["Panel.tsx"]);
  });

  it("refuses a prism.json that doesn't validate, before doing anything", async () => {
    await writeConfig({ framework: "react" });
    await expect(addCommand(["switch"], { checkRuntime: false })).rejects.toThrow(/"styling" must be one of/);
    await expect(syncCommand({})).rejects.toThrow(/"styling" must be one of/);
    expect(existsSync(components())).toBe(false);
  });
});

describe("prism sync (react-native)", () => {
  beforeEach(() => writeConfig({ framework: "react-native", components: [] }));

  it("regenerates installed components with the native recipe, without stylesheet warnings", async () => {
    await addCommand(["switch"], { checkRuntime: false });
    const file = path.join(components(), "Switch.tsx");
    await fs.writeFile(file, "// customized\n");
    logs.length = 0;

    await syncCommand({});

    expect(injectedRecipe(await fs.readFile(file, "utf8"))).toEqual(switchRecipe());
    expect(logs).toContain("✓ Synced switch (native)");
    expect(output()).not.toContain("tokens.css");
    await expect(syncCommand({ style: "css" })).rejects.toThrow(/--style doesn't apply/);
    expect((await readConfig()).styling).toBeUndefined();
  });

  it("writes nothing when any component can't be generated, and says why", async () => {
    await writeConfig({ framework: "react-native", components: ["card", "switch"] });

    await syncCommand({});

    expect(process.exitCode).toBe(1);
    expect(output()).toMatch(/✗ Nothing synced:\n\[prism\] "card" isn't available for React Native/);
    expect(existsSync(components())).toBe(false);
  });

  it("writes nothing when an installed component gained a dependency it can't generate", async () => {
    const registry = await fixtureRegistry({ toggle: { registryDependencies: ["box"] } });
    await writeConfig({ framework: "react-native", components: ["toggle"], registryPath: registry });

    await syncCommand({});

    expect(process.exitCode).toBe(1);
    expect(output()).toContain('"box" is portable but has no React Native template yet');
    expect(existsSync(components())).toBe(false);
  });
});

describe("web targets are unchanged", () => {
  it("a react project still gets Tailwind classes, never the native recipe", async () => {
    await writeConfig({ framework: "react", styling: "tailwind", components: [] });
    await addCommand(["switch"], { checkRuntime: false });
    const source = await fs.readFile(path.join(components(), "Switch.tsx"), "utf8");
    expect(source).toContain("tailwindSlots(");
    expect(source).not.toContain("NativeRecipe");
    expect(source).not.toContain("prism-react-native");
  });

  it("a web project refuses a recipe from a newer format with the update message, writing nothing", async () => {
    await writeConfig({ framework: "react", styling: "css-modules", components: [] });
    const registry = await fixtureRegistry({});
    const recipePath = path.join(registry, "components/card/recipe.json");
    const recipe = JSON.parse(await fs.readFile(recipePath, "utf8"));
    await fs.writeFile(recipePath, JSON.stringify({ ...recipe, format: 3 }));

    await expect(addCommand(["card"], { registry, checkRuntime: false })).rejects.toThrow(
      /Component "card" can't be installed: Recipe "card" is format 3, .*Update @defied\/prism-cli/,
    );
    await expect(fs.readdir(components())).rejects.toThrow(/ENOENT/);
    expect((await readConfig()).components).toEqual([]);
  });

  it("a web project still installs a blocked component", async () => {
    await writeConfig({ framework: "vue", styling: "css", components: [] });
    await addCommand(["card"], { checkRuntime: false });
    expect(existsSync(path.join(components(), "card"))).toBe(true);
  });
});

describe("prism.json validation", () => {
  it("accepts each framework's shape", () => {
    expect(validateConfig({ framework: "react-native", componentsPath: "c" }).framework).toBe("react-native");
    expect(validateConfig({ framework: "vue", styling: "css", componentsPath: "c", registryPath: "r", components: [] }).styling).toBe("css");
  });

  it.each([
    [{ framework: "react-native", styling: "tailwind", componentsPath: "c" }, /React Native has no "styling"/],
    [{ framework: "react", componentsPath: "c" }, /"styling" must be one of/],
    [{ framework: "svelte", styling: "css", componentsPath: "c" }, /"framework" must be one of/],
    [{ framework: null, styling: "css", componentsPath: "c" }, /"framework" must be one of/],
    [{ framework: "react", styling: "css" }, /"componentsPath"/],
    [{ framework: "react", styling: "css", componentsPath: "" }, /"componentsPath"/],
    [{ framework: "react", styling: "css", componentsPath: "  " }, /"componentsPath"/],
    [{ framework: "react", styling: "css", componentsPath: 3 }, /"componentsPath"/],
    [{ framework: "react", styling: "css", componentsPath: "c", components: "button" }, /"components" must be an array/],
    [{ framework: "react", styling: "css", componentsPath: "c", components: [1] }, /"components" must be an array/],
    [{ framework: "react", styling: "css", componentsPath: "c", registryPath: 3 }, /"registryPath"/],
    [[], /must be a JSON object/],
    [null, /must be a JSON object/],
  ])("rejects %j", (config, message) => {
    expect(() => validateConfig(config)).toThrow(message);
  });
});

describe("checkNativeInstallable", () => {
  const manifest = () => readRegistryComponent("switch").manifest;
  const blockedWith = (count: number): ComponentManifest => {
    const m = manifest();
    const entry = { slot: "root", origin: "base", path: "", property: "cursor", reason: "web-only property" };
    return { ...m, portability: { ...m.portability!, native: "blocked", undecided: Array(count).fill(entry) } };
  };
  const listed = (error = "") => error.split("\n").filter((line) => line.startsWith("  - "));

  it("installs ready components silently", () => {
    expect(checkNativeInstallable(manifest())).toEqual({});
  });

  it("warns for unverified components (portable, no parity test)", () => {
    const m = manifest();
    const result = checkNativeInstallable({ ...m, portability: { ...m.portability!, native: "unverified" } });
    expect(result.error).toBeUndefined();
    expect(result.warning).toMatch(/no web\/native parity test/);
  });

  it("refuses manifests from registries without portability data", () => {
    expect(checkNativeInstallable({ ...manifest(), portability: undefined }).error).toMatch(/without portability data/);
  });

  it("says declaration for one, and lists up to 12 without a count", () => {
    expect(checkNativeInstallable(blockedWith(1)).error).toContain("has 1 declaration with no native equivalent");
    const twelve = checkNativeInstallable(blockedWith(12)).error;
    expect(twelve).toContain("has 12 declarations with");
    expect(listed(twelve)).toHaveLength(12);
    expect(twelve).not.toContain("more");
  });

  it("caps the list at 12 and counts the rest", () => {
    const error = checkNativeInstallable(blockedWith(13)).error;
    expect(listed(error)).toHaveLength(12);
    expect(error).toContain("…and 1 more");
  });
});

describe("prism init (react-native)", () => {
  const init = (extra: object = {}) =>
    initCommand({ cwd: dir, yes: true, install: false, framework: "react-native", ...extra });

  it.each([
    [{ react: "19.0.0", "react-native": "0.85.0" }, "react-native"],
    [{ expo: "54.0.0", react: "19.0.0", "react-native": "0.85.0" }, "react-native"],
    // Web apps that alias react-native to react-native-web, or Next with RN deps
    [{ react: "19.0.0", "react-native": "npm:react-native-web@0.21.0" }, "react"],
    [{ next: "15.0.0", react: "19.0.0", "react-native": "0.85.0" }, "react"],
  ])("detects %j as %s", async (dependencies, framework) => {
    await fs.writeFile(path.join(dir, "package.json"), JSON.stringify({ dependencies }));
    expect((await detectProject(dir)).framework).toBe(framework);
  });

  it("writes a styling-free config, adds the starter component and points at the provider", async () => {
    // A src/ project: components go to src/components/ui
    await fs.mkdir(path.join(dir, "src"), { recursive: true });
    await init({ add: ["switch"] });

    expect(await readConfig()).toEqual({ framework: "react-native", componentsPath: "src/components/ui", components: ["switch"] });
    expect(existsSync(path.join(components(), "Switch.tsx"))).toBe(true);
    expect(output()).toContain("✓ Prism initialized (react-native)");
    // The RN adapter, plus the React hooks the templates import from prism-react/native
    const install = logs.flatMap((l) => l.split("\n")).find((line) => line.includes("npm install")) ?? "";
    expect(install.match(/@defied\/[a-z-]+(?=@\^)/g)).toEqual([
      "@defied/prism-tokens",
      "@defied/prism-react-native",
      "@defied/prism-react",
      "@defied/prism-core",
    ]);
    expect(output()).toContain('import { PrismProvider } from "@defied/prism-react-native";');
    expect(output()).toContain("<PrismProvider theme=");
    // No stylesheet or theme work on native
    expect(output()).not.toMatch(/tokens\.css|prism-theme|theme --primary/);
  });

  it("suggests the RN starter component when none was added", async () => {
    await init();
    expect(output()).toContain("npx @defied/prism-cli add switch");
  });

  it("rejects web-only flags, bad paths and uninstallable components before writing prism.json", async () => {
    await expect(init({ style: "css" })).rejects.toThrow(/--style doesn't apply/);
    await expect(init({ primary: "#0d9488" })).rejects.toThrow(/--primary isn't supported for React Native/);
    await expect(init({ add: ["card"] })).rejects.toThrow(/"card" isn't available for React Native/);
    await expect(init({ componentsPath: "" })).rejects.toThrow(/--components-path can't be empty/);
    expect(existsSync(path.join(dir, "prism.json"))).toBe(false);
  });

  it("hints at --framework when the framework was detected", async () => {
    await fs.writeFile(path.join(dir, "package.json"), JSON.stringify({ dependencies: { "react-native": "0.85.0" } }));
    await expect(initCommand({ cwd: dir, yes: true, install: false, style: "css" })).rejects.toThrow(
      /detected from package\.json; pass --framework react or vue/,
    );
  });

  it("offers only components whose dependencies can be generated too", async () => {
    const registry = await fixtureRegistry({
      row: { registryDependencies: ["switch", "card"] },
      toggle: { registryDependencies: ["switch"] },
    });
    expect(await nativeComponents(registry)).toEqual(["switch", "toggle"]);
  });
});

describe("prism theme", () => {
  it("refuses in a React Native project instead of writing a stylesheet", async () => {
    await writeConfig({ framework: "react-native" });
    await expect(themeCommand({ primary: "#0d9488", out: "theme.css" })).rejects.toThrow(/React Native doesn't use/);
    expect(existsSync(path.join(dir, "theme.css"))).toBe(false);
  });

  it("still themes web projects and projects without prism.json", async () => {
    await themeCommand({ primary: "#0d9488", out: "a.css" });
    await writeConfig({ framework: "react", styling: "css" });
    await themeCommand({ primary: "#0d9488", out: "b.css" });
    expect(existsSync(path.join(dir, "a.css")) && existsSync(path.join(dir, "b.css"))).toBe(true);
  });
});
