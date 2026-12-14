import { promises as fs } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const prompts = vi.hoisted(() => ({
  select: vi.fn(),
  input: vi.fn(),
  confirm: vi.fn(),
  checkbox: vi.fn(),
}));
vi.mock("@inquirer/prompts", () => prompts);

import { automationCommand, detectProject, initCommand, isAutomated, planInit } from "../src/commands/init";

let dir: string;
const readConfig = async () => JSON.parse(await fs.readFile(join(dir, "prism.json"), "utf8"));
const writePackageJson = (deps: Record<string, string>) =>
  fs.writeFile(join(dir, "package.json"), JSON.stringify({ dependencies: deps }));

/** Pretend a developer is at the terminal. */
function stubTerminal(tty: boolean) {
  vi.stubEnv("CI", "");
  for (const stream of [process.stdin, process.stdout]) {
    Object.defineProperty(stream, "isTTY", { value: tty, configurable: true });
  }
}

beforeEach(async () => {
  dir = await fs.mkdtemp(join(tmpdir(), "prism-init-flows-"));
  vi.spyOn(console, "log").mockImplementation(() => {});
  vi.spyOn(console, "warn").mockImplementation(() => {});
  for (const prompt of Object.values(prompts)) prompt.mockReset();
});
afterEach(async () => {
  vi.restoreAllMocks();
  vi.unstubAllEnvs();
  await fs.rm(dir, { recursive: true, force: true });
});

describe("choosing the flow", () => {
  it("automates with --yes, without a terminal, or in CI", () => {
    stubTerminal(true);
    expect(isAutomated({})).toBe(false);
    expect(isAutomated({ yes: true })).toBe(true);
    vi.stubEnv("CI", "true");
    expect(isAutomated({})).toBe(true);
    stubTerminal(false);
    expect(isAutomated({})).toBe(true);
  });
});

describe("detectProject", () => {
  it("reads the framework and Tailwind from package.json", async () => {
    expect(await detectProject(dir)).toEqual({ hasPackageJson: false, tailwind: false });
    await writePackageJson({ nuxt: "^4.0.0", tailwindcss: "^4.0.0" });
    expect(await detectProject(dir)).toMatchObject({ framework: "vue", tailwind: true });
    await writePackageJson({ next: "^16.0.0" });
    expect(await detectProject(dir)).toMatchObject({ framework: "react", tailwind: false });
  });
});

describe("automation flow", () => {
  it("never prompts and fills gaps from the project", async () => {
    await writePackageJson({ vue: "^3.5.0" });
    await initCommand({ cwd: dir, yes: true, install: false });
    expect(await readConfig()).toMatchObject({ framework: "vue", styling: "css-modules", componentsPath: "components/ui" });
    for (const prompt of Object.values(prompts)) expect(prompt).not.toHaveBeenCalled();
  });

  it("uses flags over detection", async () => {
    await writePackageJson({ vue: "^3.5.0" });
    await initCommand({ cwd: dir, yes: true, install: false, framework: "react", style: "css", componentsPath: "app/ui" });
    expect(await readConfig()).toMatchObject({ framework: "react", styling: "css", componentsPath: "app/ui" });
  });

  it("fails instead of asking to overwrite prism.json", async () => {
    await initCommand({ cwd: dir, yes: true, install: false });
    await expect(initCommand({ cwd: dir, yes: true, install: false })).rejects.toThrow(/--force/);
    await initCommand({ cwd: dir, yes: true, install: false, force: true, style: "css" });
    expect((await readConfig()).styling).toBe("css");
  });

  it("rejects unknown components before writing anything", async () => {
    await expect(initCommand({ cwd: dir, yes: true, install: false, add: ["button", "nope"] })).rejects.toThrow(
      /Unknown component: nope/,
    );
    await expect(fs.access(join(dir, "prism.json"))).rejects.toThrow();
  });

  it("adds the requested components", async () => {
    await initCommand({ cwd: dir, yes: true, install: false, add: ["badge"] });
    expect((await readConfig()).components).toEqual(["badge"]);
    await expect(fs.access(join(dir, "components/ui/Badge.tsx"))).resolves.toBeUndefined();
  });
});

describe("developer flow", () => {
  beforeEach(() => stubTerminal(true));

  it("asks only what the flags leave open, suggesting detected answers", async () => {
    await writePackageJson({ react: "^19.0.0", tailwindcss: "^4.0.0" });
    prompts.select.mockResolvedValueOnce("tailwind");
    prompts.input.mockResolvedValueOnce("src/ui").mockResolvedValueOnce("");
    prompts.checkbox.mockResolvedValueOnce([]);

    const plan = await planInit({ cwd: dir, framework: "react", install: false }, dir, false);

    // Framework came from the flag: only styling is a select
    expect(prompts.select).toHaveBeenCalledTimes(1);
    expect(prompts.select.mock.calls[0]![0]).toMatchObject({ message: "Styling", default: "tailwind" });
    expect(plan).toEqual({
      framework: "react",
      styling: "tailwind",
      componentsPath: "src/ui",
      primary: undefined,
      packageManager: undefined,
      add: [],
    });
  });

  it("offers every registry component to start with", async () => {
    prompts.select.mockResolvedValueOnce("vue").mockResolvedValueOnce("css");
    prompts.input.mockResolvedValueOnce("").mockResolvedValueOnce("");
    prompts.checkbox.mockResolvedValueOnce(["header"]);

    const plan = await planInit({ install: false }, dir, false);
    const names = prompts.checkbox.mock.calls[0]![0].choices.map((choice: { value: string }) => choice.value);
    expect(names).toContain("header");
    expect(names).toContain("button");
    expect(plan).toMatchObject({ framework: "vue", styling: "css", componentsPath: "components/ui", add: ["header"] });
  });

  it("for React Native, asks no styling or brand color and offers only installable components", async () => {
    await writePackageJson({ react: "^19.0.0", "react-native": "^0.85.0" });
    prompts.select.mockResolvedValueOnce("react-native");
    prompts.input.mockResolvedValueOnce("");
    prompts.checkbox.mockResolvedValueOnce(["switch"]);

    const plan = await planInit({ install: false }, dir, false);

    // Only the framework is a select, suggested from package.json, with RN marked experimental
    expect(prompts.select).toHaveBeenCalledTimes(1);
    const frameworkPrompt = prompts.select.mock.calls[0]![0];
    expect(frameworkPrompt).toMatchObject({ message: "Framework", default: "react-native" });
    expect(frameworkPrompt.choices).toContainEqual(
      expect.objectContaining({ name: "React Native (experimental)", value: "react-native" }),
    );
    // Components directory only: no brand color prompt
    expect(prompts.input).toHaveBeenCalledTimes(1);
    const offered = prompts.checkbox.mock.calls[0]![0].choices.map((choice: { value: string }) => choice.value);
    expect(offered).toEqual(["button", "switch"]);
    expect(plan).toEqual({
      framework: "react-native",
      styling: undefined,
      componentsPath: "components/ui",
      primary: undefined,
      packageManager: undefined,
      add: ["switch"],
    });
    expect(automationCommand(plan!, { defaultComponentsPath: "components/ui" })).toBe(
      "npx @defied/prism-cli init --yes --framework react-native --add switch",
    );
  });

  it("asks before overwriting prism.json, and leaves it when declined", async () => {
    await fs.writeFile(join(dir, "prism.json"), `{"framework":"vue"}`);
    prompts.confirm.mockResolvedValueOnce(false);
    await initCommand({ cwd: dir, install: false, framework: "react", style: "css", componentsPath: "x", primary: "#0d9488", add: [] });
    expect(await fs.readFile(join(dir, "prism.json"), "utf8")).toBe(`{"framework":"vue"}`);
  });

  it("ends with the equivalent automation command", async () => {
    await initCommand({ cwd: dir, install: false, framework: "vue", style: "css", componentsPath: "src/ui", primary: "#0d9488", add: [] });
    const output = vi.mocked(console.log).mock.calls.flat().join("\n");
    expect(output).toContain(
      'npx @defied/prism-cli init --yes --framework vue --style css --components-path "src/ui" --primary "#0d9488" --no-install',
    );
    for (const prompt of Object.values(prompts)) expect(prompt).not.toHaveBeenCalled();
  });
});

describe("automationCommand", () => {
  const plan = { framework: "react", styling: "tailwind", componentsPath: "src/components/ui", add: [], packageManager: "pnpm" } as const;

  it("omits defaults", () => {
    expect(automationCommand({ ...plan, add: [] }, { defaultComponentsPath: "src/components/ui" })).toBe(
      "npx @defied/prism-cli init --yes --framework react --style tailwind --package-manager pnpm",
    );
  });

  it("spells out the components path when the project's default isn't known or differs", () => {
    const path = '--components-path "src/components/ui"';
    expect(automationCommand({ ...plan, add: [] })).toContain(path);
    expect(automationCommand({ ...plan, add: [] }, { defaultComponentsPath: "components/ui" })).toContain(path);
  });
});

describe("default components directory", () => {
  it("is src/components/ui when the project has a src/ directory", async () => {
    await writePackageJson({ next: "^16.0.0", react: "^19.0.0" });
    await fs.mkdir(join(dir, "src"));
    await initCommand({ cwd: dir, yes: true, install: false, add: ["badge"] });
    expect((await readConfig()).componentsPath).toBe("src/components/ui");
    await expect(fs.access(join(dir, "src/components/ui/Badge.tsx"))).resolves.toBeUndefined();
  });

  it("is components/ui when there is no src/ (create-next-app without --src-dir)", async () => {
    await writePackageJson({ next: "^16.0.0", react: "^19.0.0" });
    await fs.mkdir(join(dir, "app"));
    await initCommand({ cwd: dir, yes: true, install: false, add: ["badge"] });
    expect((await readConfig()).componentsPath).toBe("components/ui");
    await expect(fs.access(join(dir, "components/ui/Badge.tsx"))).resolves.toBeUndefined();
    await expect(fs.access(join(dir, "src"))).rejects.toThrow();
  });

  it("isn't fooled by a file named src", async () => {
    await fs.writeFile(join(dir, "src"), "");
    const plan = await planInit({ install: false, add: [] }, dir, true);
    expect(plan?.componentsPath).toBe("components/ui");
  });

  it("is what the developer flow suggests", async () => {
    stubTerminal(true);
    prompts.select.mockResolvedValueOnce("react").mockResolvedValueOnce("css");
    prompts.input.mockResolvedValueOnce("").mockResolvedValueOnce("");
    prompts.checkbox.mockResolvedValueOnce([]);

    const plan = await planInit({ install: false }, dir, false);
    expect(prompts.input.mock.calls[0]![0]).toMatchObject({ message: "Components directory", default: "components/ui" });
    expect(plan?.componentsPath).toBe("components/ui");
  });

  it("is left out of the automation command only when it's the project's default", async () => {
    stubTerminal(true);
    await initCommand({ cwd: dir, install: false, framework: "react", style: "css", add: [], primary: "#0d9488", componentsPath: "components/ui" });
    await fs.rm(join(dir, "prism.json"));
    // The first run's theme file already created src/: the default it echoed
    // was detected before that. Now src/ is there from the start.
    await fs.mkdir(join(dir, "src"), { recursive: true });
    await initCommand({ cwd: dir, install: false, framework: "react", style: "css", add: [], primary: "#0d9488", componentsPath: "components/ui" });
    const commands = vi
      .mocked(console.log)
      .mock.calls.flat()
      .filter((line): line is string => typeof line === "string" && line.includes("init --yes"));
    expect(commands).toHaveLength(2);
    // No src/: components/ui is the default, so the command doesn't repeat it
    expect(commands[0]).not.toContain("--components-path");
    // With src/ the default is src/components/ui: the command must say components/ui
    expect(commands[1]).toContain('--components-path "components/ui"');
  });
});
