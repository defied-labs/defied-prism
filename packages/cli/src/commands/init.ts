import { spawnSync } from "node:child_process";
import { existsSync, statSync } from "node:fs";
import fs from "node:fs/promises";
import path from "node:path";

import { buildThemeCss } from "@defied/prism-tokens";
import { checkbox, confirm, input, select } from "@inquirer/prompts";

import type { PrismConfig, Styling } from "../config/types";
import { defaultRegistryPath } from "../registry/defaultRegistry";

import { runtimeFloor, runtimePackageNames } from "../runtime-versions";
import { validateConfig } from "../config/loadConfig";
import { addCommand, assertNativeAddable } from "./add";

export type PackageManager = "npm" | "pnpm" | "yarn" | "bun";

/**
 * Every option is a flag. In the developer flow, anything a flag doesn't
 * answer is asked; in the automation flow (`--yes`, no TTY, or CI) nothing
 * is asked: missing options fall back to what the project suggests.
 */
export interface InitOptions {
  /** Default: detected from package.json, else react. */
  framework?: PrismConfig["framework"];
  /** Default: tailwind when the project uses Tailwind (or has no package.json), else css-modules. Web only. */
  style?: Styling;
  /** Where components are written. Default: src/components/ui, or components/ui when the project has no src/ directory. */
  componentsPath?: string;
  /** Brand color. Default: none (Prism's palette). Web only for now. */
  primary?: string;
  /** Package manager. Default: from the lockfile, else npm. */
  packageManager?: PackageManager;
  /** Components to add once initialized. */
  add?: string[];
  /** `--no-install` sets this to false. */
  install?: boolean;
  /** Overwrite an existing prism.json. */
  force?: boolean;
  /** Never prompt (the automation flow). */
  yes?: boolean;
  cwd?: string;
}

const STYLESHEET_CANDIDATES = [
  "src/app/globals.css",
  "app/globals.css",
  "src/app/index.css",
  "app/index.css",
  "src/styles/globals.css",
  "styles/globals.css",
  "src/index.css",
  "src/main.css",
  "src/style.css",
  "src/styles.css",
  "src/assets/main.css",
  "src/app.css",
  "app/app.css",
];

const TAILWIND_IMPORT = /^\s*@import\s+["']tailwindcss["'].*$/m;

/**
 * Where components go unless told otherwise: next to the app's code. Under
 * src/ when the project has one (Vite, create-next-app --src-dir), else at
 * the root, beside app/ (create-next-app's default).
 */
export function defaultComponentsPath(cwd: string): string {
  return statSync(path.join(cwd, "src"), { throwIfNoEntry: false })?.isDirectory()
    ? "src/components/ui"
    : "components/ui";
}

const isInteractive = () => Boolean(process.stdin.isTTY && process.stdout.isTTY);
const isCI = () => Boolean(process.env.CI) && process.env.CI !== "false";

/** The automation flow: `--yes`, or nobody at a terminal to answer. */
export function isAutomated(options: Pick<InitOptions, "yes">): boolean {
  return Boolean(options.yes) || !isInteractive() || isCI();
}

export interface DetectedProject {
  hasPackageJson: boolean;
  framework?: PrismConfig["framework"];
  tailwind: boolean;
}

/** What the project's package.json says about it. */
export async function detectProject(cwd: string): Promise<DetectedProject> {
  const file = path.join(cwd, "package.json");
  if (!existsSync(file)) return { hasPackageJson: false, tailwind: false };
  let deps: Record<string, string> = {};
  try {
    const pkg = JSON.parse(await fs.readFile(file, "utf8"));
    deps = { ...pkg.dependencies, ...pkg.devDependencies };
  } catch {
    // An unreadable package.json suggests nothing
  }
  const has = (name: string) => name in deps;
  // Checked first: React Native projects (Expo included) also depend on
  // react. A react-native alias to react-native-web, or Next, means a web app
  const nativeSpec = deps["react-native"];
  const nativeApp = nativeSpec !== undefined && !nativeSpec.includes("react-native-web") && !has("next");
  const framework = nativeApp
    ? "react-native"
    : has("vue") || has("nuxt")
      ? "vue"
      : has("react") || has("next")
        ? "react"
        : undefined;
  return { hasPackageJson: true, framework, tailwind: has("tailwindcss") };
}

/** Registry component names, for the starter components question and `--add` validation. */
export async function registryComponents(registryPath = defaultRegistryPath()): Promise<string[]> {
  const dir = path.join(registryPath, "components");
  const entries = await fs.readdir(dir, { withFileTypes: true });
  return entries
    .filter((entry) => entry.isDirectory() && existsSync(path.join(dir, entry.name, "manifest.json")))
    .map((entry) => entry.name)
    .sort();
}

/** Registry components `prism add` can install for React Native, dependencies included. */
export async function nativeComponents(registryPath = defaultRegistryPath()): Promise<string[]> {
  const names = await registryComponents(registryPath);
  const installable = await Promise.all(
    names.map((name) =>
      assertNativeAddable([name], registryPath).then(
        () => true,
        () => false,
      ),
    ),
  );
  return names.filter((_, i) => installable[i]);
}

/** The package manager a lockfile commits the project to, if any. */
export function detectPackageManager(cwd: string): PackageManager | undefined {
  if (existsSync(path.join(cwd, "pnpm-lock.yaml"))) return "pnpm";
  if (existsSync(path.join(cwd, "yarn.lock"))) return "yarn";
  if (existsSync(path.join(cwd, "bun.lockb")) || existsSync(path.join(cwd, "bun.lock"))) return "bun";
  if (existsSync(path.join(cwd, "package-lock.json"))) return "npm";
  return undefined;
}

async function resolvePackageManager(
  cwd: string,
  preferred: PackageManager | undefined,
  automated: boolean,
): Promise<PackageManager> {
  const detected = detectPackageManager(cwd);
  if (preferred) {
    if (detected && detected !== preferred) {
      console.warn(`⚠ Using ${preferred}, but this project has a ${detected} lockfile.`);
    }
    return preferred;
  }
  // A lockfile already answers the question; asking would invite a mismatch
  if (detected) return detected;
  if (automated) return "npm";
  return select<PackageManager>({
    message: "Package manager",
    choices: [
      { name: "npm", value: "npm" },
      { name: "pnpm", value: "pnpm" },
      { name: "yarn", value: "yarn" },
      { name: "bun", value: "bun" },
    ],
  });
}

/** Install specs, each floored at the version the templates were built against. */
export function runtimePackages(framework: PrismConfig["framework"]) {
  return runtimePackageNames(framework).map((name) => `${name}@^${runtimeFloor(name)}`);
}

/** App entry files whose stylesheet imports name the global stylesheet. */
const ENTRY_FILES = [
  "src/app/layout",
  "app/layout",
  "src/pages/_app",
  "pages/_app",
  "src/main",
  "src/index",
  "app/root",
].flatMap((base) => [".tsx", ".jsx", ".ts", ".js"].map((ext) => `${base}${ext}`));

const CSS_IMPORT = /^\s*import\s+["'](\.{1,2}\/[^"']+\.css)["'];?/gm;

/** True if `file` is `root` or inside it. */
const isInside = (root: string, file: string) => {
  const rel = path.relative(root, file);
  return rel !== "" && !rel.startsWith("..") && !path.isAbsolute(rel);
};

/** Existing stylesheets imported (relatively) by the app's entry files, inside the project. */
async function entryStylesheets(cwd: string): Promise<string[]> {
  const root = path.resolve(cwd);
  const entries = ENTRY_FILES.map((rel) => path.join(root, rel)).filter((file) => existsSync(file));
  const imported = await Promise.all(
    entries.map(async (entry) => {
      const source = await fs.readFile(entry, "utf8");
      return [...source.matchAll(CSS_IMPORT)].map((m) => path.resolve(path.dirname(entry), m[1]!));
    }),
  );
  return [...new Set(imported.flat())].filter((file) => isInside(root, file) && existsSync(file));
}

/** The first stylesheet that imports Tailwind, else the first one. */
async function preferTailwind(files: string[]): Promise<string | undefined> {
  for (const file of files) {
    if (TAILWIND_IMPORT.test(await fs.readFile(file, "utf8"))) return file;
  }
  return files[0];
}

/**
 * The project's global stylesheet: one the app entry (Next layout/_app, Vite
 * main) imports, else a conventional path; Tailwind-importing ones first.
 */
export async function findGlobalStylesheet(cwd: string): Promise<string | undefined> {
  const imported = await preferTailwind(await entryStylesheets(cwd));
  if (imported) return imported;
  const existing = STYLESHEET_CANDIDATES.map((rel) => path.join(cwd, rel)).filter((file) => existsSync(file));
  return preferTailwind(existing);
}

/**
 * Adds the Prism imports to a stylesheet, skipping ones already present.
 * Order: tailwindcss → tokens.css → tailwind.css → theme file.
 */
export function addStylesheetImports(css: string, styling: Styling, themeImport?: string) {
  const wanted = [`@import "@defied/prism-tokens/tokens.css";`];
  if (styling === "tailwind") wanted.push(`@import "@defied/prism-tokens/tailwind.css";`);
  if (themeImport) wanted.push(`@import "${themeImport}";`);

  const missing = wanted.filter((line) => !css.includes(line.slice(9, -2)));
  if (missing.length === 0) return css;

  const block = missing.join("\n");
  const tailwind = css.match(TAILWIND_IMPORT);
  if (tailwind?.index !== undefined) {
    const end = tailwind.index + tailwind[0].length;
    return `${css.slice(0, end)}\n${block}${css.slice(end)}`;
  }
  return `${block}\n${css}`;
}

function validateColor(color: string) {
  buildThemeCss({ light: { primary: color } });
}

async function promptBrandColor(): Promise<string | undefined> {
  const answer = await input({
    message: "Brand color (hex, rgb() or oklch(); Enter to skip)",
    validate: (value) => {
      if (!value.trim()) return true;
      try {
        validateColor(value.trim());
        return true;
      } catch (error) {
        return error instanceof Error ? error.message : String(error);
      }
    },
  });
  return answer.trim() || undefined;
}

function installPackages(cwd: string, pm: PackageManager, framework: PrismConfig["framework"]) {
  const args = [pm === "npm" ? "install" : "add", ...runtimePackages(framework)];
  console.log(`\n→ ${pm} ${args.join(" ")}`);
  const result = spawnSync(pm, args, { cwd, stdio: "inherit", shell: process.platform === "win32" });
  if (result.status !== 0) {
    console.warn(`\n⚠ Install failed. Run it yourself:\n  ${pm} ${args.join(" ")}`);
    return false;
  }
  return true;
}

export interface InitPlan {
  framework: PrismConfig["framework"];
  /** Undefined for React Native, which has no styling choice. */
  styling?: Styling;
  componentsPath: string;
  primary?: string;
  /** Undefined: don't install (no package.json, or `--no-install`). */
  packageManager?: PackageManager;
  add: string[];
}

/**
 * Resolves every answer before anything is written: from flags, then (in
 * the developer flow) prompts, then what the project suggests. Returns
 * null when the developer declines to overwrite prism.json.
 */
export async function planInit(options: InitOptions, cwd: string, automated: boolean): Promise<InitPlan | null> {
  if (existsSync(path.join(cwd, "prism.json")) && !options.force) {
    if (automated) throw new Error("[prism] prism.json already exists. Pass --force to overwrite it.");
    if (!(await confirm({ message: "prism.json already exists. Overwrite it?", default: false }))) return null;
  }

  const project = await detectProject(cwd);
  const suggestedStyling = project.tailwind || !project.hasPackageJson ? "tailwind" : "css-modules";

  // Fail on bad flags before asking anything
  if (options.primary) validateColor(options.primary);
  if (options.componentsPath !== undefined && options.componentsPath.trim() === "") {
    throw new Error("[prism] --components-path can't be empty.");
  }
  const known = await registryComponents();
  const unknown = (options.add ?? []).filter((name) => !known.includes(name));
  if (unknown.length) {
    throw new Error(
      `[prism] Unknown component${unknown.length > 1 ? "s" : ""}: ${unknown.join(", ")}. Available: ${known.join(", ")}.`,
    );
  }

  const framework =
    options.framework ??
    (automated
      ? (project.framework ?? "react")
      : await select<PrismConfig["framework"]>({
          message: "Framework",
          default: project.framework ?? "react",
          choices: [
            { name: "React", value: "react" },
            { name: "Vue", value: "vue" },
            {
              name: "React Native (experimental)",
              value: "react-native",
              description: "Components that have a React Native template; more in each release",
            },
          ],
        }));

  const native = framework === "react-native";
  if (native && options.style) {
    const hint = options.framework ? "" : " (detected from package.json; pass --framework react or vue for a web project)";
    throw new Error(`[prism] --style doesn't apply to React Native${hint}: components are styled from their recipe at runtime.`);
  }
  if (native && options.primary) {
    throw new Error("[prism] --primary isn't supported for React Native yet; Prism's palette is used.");
  }
  // Before prism.json is written: the components and every dependency they bring
  if (native && options.add?.length) await assertNativeAddable(options.add, defaultRegistryPath());

  const styling: Styling | undefined = native
    ? undefined
    : (options.style ??
      (automated
        ? suggestedStyling
        : await select<Styling>({
            message: "Styling",
            default: suggestedStyling,
            choices: [
              { name: "Tailwind CSS", value: "tailwind", description: project.tailwind ? "Detected in package.json" : undefined },
              { name: "CSS Modules", value: "css-modules" },
              { name: "Plain CSS", value: "css" },
            ],
          })));

  const suggestedPath = defaultComponentsPath(cwd);
  const componentsPath =
    options.componentsPath ??
    (automated
      ? suggestedPath
      : (await input({ message: "Components directory", default: suggestedPath })).trim() || suggestedPath);

  const primary = options.primary ?? (automated || native ? undefined : await promptBrandColor());

  const packageManager =
    options.install !== false && project.hasPackageJson
      ? await resolvePackageManager(cwd, options.packageManager, automated)
      : undefined;

  const add = options.add ?? (automated ? [] : await pickComponents(native ? await nativeComponents() : known));

  return { framework, styling, componentsPath, primary, packageManager, add };
}

async function pickComponents(offered: string[]): Promise<string[]> {
  if (offered.length === 0) return [];
  return checkbox<string>({
    message: "Add components now (Space to select, Enter to continue)",
    choices: offered.map((name) => ({ name, value: name })),
    pageSize: 12,
  });
}

/**
 * The non-interactive command that reproduces a plan, for CI and scripts.
 * The components path is left out only when it's `defaultComponentsPath`,
 * the project's default as detected before init wrote anything.
 */
export function automationCommand(
  plan: InitPlan,
  options: Pick<InitOptions, "install" | "force"> & { defaultComponentsPath?: string } = {},
): string {
  const args = ["npx @defied/prism-cli init --yes", `--framework ${plan.framework}`];
  if (plan.styling) args.push(`--style ${plan.styling}`);
  if (plan.componentsPath !== options.defaultComponentsPath) {
    args.push(`--components-path ${JSON.stringify(plan.componentsPath)}`);
  }
  if (plan.primary) args.push(`--primary ${JSON.stringify(plan.primary)}`);
  if (plan.packageManager) args.push(`--package-manager ${plan.packageManager}`);
  if (options.install === false) args.push("--no-install");
  if (plan.add.length) args.push(`--add ${plan.add.join(" ")}`);
  if (options.force) args.push("--force");
  return args.join(" ");
}

/** Theme file and stylesheet imports; returns the steps left to the developer. */
async function setUpWebStyles(cwd: string, styling: Styling, primary: string | undefined): Promise<string[]> {
  const manual: string[] = [];
  const theme = primary ? buildThemeCss({ light: { primary }, dark: { primary } }) : undefined;
  const stylesheet = await findGlobalStylesheet(cwd);
  const themeDir = stylesheet ? path.dirname(stylesheet) : path.join(cwd, "src");
  const themePath = path.join(themeDir, "prism-theme.css");
  if (theme) {
    await fs.mkdir(themeDir, { recursive: true });
    await fs.writeFile(themePath, theme.css, "utf8");
    console.log(`✓ Wrote ${path.relative(cwd, themePath)}`);
    for (const i of theme.issues) {
      console.warn(`  ⚠ ${i.theme}: ${i.fg} on ${i.bg} is ${i.ratio.toFixed(2)}:1 (needs ${i.required}:1)`);
    }
  }

  if (stylesheet) {
    const css = await fs.readFile(stylesheet, "utf8");
    const updated = addStylesheetImports(css, styling, theme ? "./prism-theme.css" : undefined);
    if (updated !== css) {
      await fs.writeFile(stylesheet, updated, "utf8");
      console.log(`✓ Added Prism imports to ${path.relative(cwd, stylesheet)}`);
    }
  } else {
    const lines = addStylesheetImports("", styling, theme ? `./${path.relative(cwd, themePath).replace(/\\/g, "/")}` : undefined);
    manual.push(
      `No global stylesheet found; add to it${styling === "tailwind" ? ` (after @import "tailwindcss")` : ""}:\n       ${lines.trim().split("\n").join("\n       ")}`,
    );
  }
  if (!theme) manual.push(`Use your brand color (optional):\n       npx @defied/prism-cli theme --primary "#0d9488"`);
  return manual;
}

/** React Native reads tokens from the provider, not a stylesheet. */
const NATIVE_PROVIDER_STEP = `Wrap your app root in the provider (it brings Prism's tokens and the theme):
       import { PrismProvider } from "@defied/prism-react-native";
       <PrismProvider theme={useColorScheme() === "dark" ? "dark" : "light"}>…</PrismProvider>`;

export async function initCommand(options: InitOptions = {}) {
  const cwd = options.cwd ?? process.cwd();
  const automated = isAutomated(options);
  // Before init writes anything (the theme may create src/)
  const suggestedPath = defaultComponentsPath(cwd);
  const plan = await planInit(options, cwd, automated);
  if (!plan) {
    console.log("Cancelled: prism.json was left as it was.");
    return;
  }
  const { framework, styling, componentsPath, primary, packageManager: pm } = plan;

  const config: PrismConfig =
    framework === "react-native"
      ? { framework, componentsPath, components: [] }
      : { framework, styling: styling ?? "tailwind", componentsPath, components: [] };
  // Never write a prism.json the next command would reject
  validateConfig(config);
  await fs.writeFile(path.join(cwd, "prism.json"), JSON.stringify(config, null, 2) + "\n");
  console.log(`✓ Prism initialized (${[framework, config.styling].filter(Boolean).join(", ")})`);

  // Dependencies
  const manual: string[] = [];
  if (pm) {
    if (installPackages(cwd, pm, framework)) console.log("✓ Installed runtime packages");
  } else {
    const reason = options.install === false ? "Install the runtime" : "No package.json found; install the runtime";
    manual.push(`${reason}:\n       npm install ${runtimePackages(framework).join(" ")}`);
  }

  // Tokens and theme: a stylesheet on the web, the provider on React Native
  manual.push(...(config.styling ? await setUpWebStyles(cwd, config.styling, primary) : [NATIVE_PROVIDER_STEP]));

  // Starter components (`add` reads prism.json from the working directory)
  if (plan.add.length) {
    const previous = process.cwd();
    if (cwd !== previous) process.chdir(cwd);
    try {
      // init installs (or lists) the floored runtime packages itself
      await addCommand(plan.add, { checkRuntime: false });
    } finally {
      if (cwd !== previous) process.chdir(previous);
    }
  }

  if (!plan.add.length) {
    manual.push(`Add components:\n       npx @defied/prism-cli add ${framework === "react-native" ? "switch" : "button"}`);
  }
  console.log(`\nNext steps:\n${manual.map((step, i) => `  ${i + 1}. ${step}`).join("\n")}`);

  if (!automated) {
    console.log(`\nSame setup without questions (CI, scripts):\n  ${automationCommand(plan, { ...options, defaultComponentsPath: suggestedPath })}`);
  }
}
