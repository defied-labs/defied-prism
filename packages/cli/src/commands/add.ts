import {
  loadConfig,
  recordInstalledComponent,
  styleTarget,
} from "../config/loadConfig";
import type { PrismConfig, Styling, StyleTarget } from "../config/types";
import { warnOutdatedRuntimePackages } from "./runtime-check";
import { warnMissingStylesheetImports } from "./stylesheet-check";

import { createRegistryClient, isRegistryUrl, parseRegistryUrl } from "../registry/RegistryClient";
import { defaultRegistryPath } from "../registry/defaultRegistry";
import { checkNativeInstallable } from "../registry/native";
import { assertComponentName, assertLocalRegistryPath } from "../registry/safety";

import { createGenerator } from "../generators/GeneratorFactory";
import type { GeneratorOptions } from "../generators/TemplateGenerator";
import type { Framework } from "../registry/ComponentManifest";

import {
  compileRecipeCss,
  compileRecipeTailwind,
  lowerRecipeNative,
  type Recipe,
} from "@defied/prism-style-engine";

export interface AddOptions {
  /** Styling engine for this run only; `prism.json` is not modified. Web only. */
  style?: Styling;
  registry?: string;
  /** Allow a plain-http registry on a non-loopback host (--allow-insecure-registry). */
  allowInsecureRegistry?: boolean;
  /** Warn when installed runtime packages are older than the templates need. Default true. */
  checkRuntime?: boolean;
}

type CompiledStyles = Pick<GeneratorOptions, "slotsExpression" | "styleFile">;

/** Every target emits the same declarations from the same recipe. */
export function compileStyles(recipe: Recipe, styling: StyleTarget): CompiledStyles {
  if (styling === "native") {
    // A NativeRecipe literal the RN runtime resolves (ADR-0001 §6, §10)
    return { slotsExpression: JSON.stringify(lowerRecipeNative(recipe), null, 2), styleFile: null };
  }
  if (styling === "tailwind") {
    return {
      // Pretty-printed: these classes are meant to be read and edited
      slotsExpression: `tailwindSlots(${JSON.stringify(compileRecipeTailwind(recipe).slots, null, 2)})`,
      styleFile: null,
    };
  }

  const { css, classNames } = compileRecipeCss(
    recipe,
    styling === "css-modules" ? "modules" : "vanilla",
  );
  const entries = Object.entries(classNames).map(([slot, className]) => {
    const base =
      styling === "css-modules"
        ? `styles[${JSON.stringify(className)}]`
        : JSON.stringify(className);
    return `${JSON.stringify(slot)}: { base: ${base}, variants: {} }`;
  });
  return { slotsExpression: `{ ${entries.join(", ")} }`, styleFile: css };
}

/**
 * Throws, listing every refusal, if any of `components` can't be installed
 * for React Native; returns the warnings.
 */
export async function assertNativeInstallable(
  components: string[],
  registryPath: string,
  allowInsecure = false,
): Promise<string[]> {
  const registry = createRegistryClient(registryPath, { allowInsecure });
  const errors: string[] = [];
  const warnings: string[] = [];
  for (const name of components) {
    const { error, warning } = checkNativeInstallable(await registry.getManifest(name));
    if (error) errors.push(error);
    if (warning) warnings.push(warning);
  }
  if (errors.length > 0) throw new Error(errors.join("\n"));
  return warnings;
}

/** `assertNativeInstallable` over `components` and every registry dependency they bring. */
export async function assertNativeAddable(
  components: string[],
  registryPath: string,
  allowInsecure = false,
): Promise<string[]> {
  const order = await installOrder(components, registryPath, allowInsecure);
  return assertNativeInstallable([...order.keys()], registryPath, allowInsecure);
}

interface GenerateContext {
  framework: Framework;
  styling: StyleTarget;
  registryPath: string;
  /** Allow a plain-http registry on a non-loopback host. */
  allowInsecureRegistry?: boolean;
  componentsPath: string;
}

/**
 * Fetch, check and compile one component without writing anything; the
 * returned function writes it. A recipe the CLI can't read (a newer format,
 * say) or can't compile fails here, before any file of the run is written.
 */
export async function prepareComponent(component: string, context: GenerateContext): Promise<() => Promise<StyleTarget>> {
  const registry = createRegistryClient(context.registryPath, { allowInsecure: context.allowInsecureRegistry });
  const manifest = await registry.getManifest(component);
  if (context.framework === "react-native") {
    const { error } = checkNativeInstallable(manifest);
    if (error) throw new Error(error);
  }
  const recipe = await registry.getRecipe(component);
  const compiled = compileStyles(recipe, context.styling);
  return async () => {
    const generator = createGenerator(
      context.framework,
      registry,
      { styling: context.styling, componentsPath: context.componentsPath, ...compiled },
      manifest,
    );
    await generator.generate(manifest);
    return context.styling;
  };
}

/** Fetch, compile and write one component. Shared by `add` and `sync`. */
export async function regenerateComponent(component: string, context: GenerateContext) {
  return (await prepareComponent(component, context))();
}

/** Prepares every component, then throws listing every one that failed, or returns their writers. */
async function prepareAll(components: string[], context: GenerateContext): Promise<Map<string, () => Promise<StyleTarget>>> {
  const writers = new Map<string, () => Promise<StyleTarget>>();
  const errors: string[] = [];
  for (const name of components) {
    try {
      writers.set(name, await prepareComponent(name, context));
    } catch (error) {
      errors.push(error instanceof Error ? error.message : String(error));
    }
  }
  if (errors.length > 0) throw new Error(errors.join("\n"));
  return writers;
}

/**
 * `component` and its registry dependencies, dependencies first. Throws on
 * a cycle (a component can't need itself through its dependencies).
 */
export async function resolveInstallOrder(
  component: string,
  registryPath: string,
  allowInsecure = false,
): Promise<string[]> {
  const registry = createRegistryClient(registryPath, { allowInsecure });
  const order: string[] = [];
  const visit = async (name: string, path: string[]) => {
    if (path.includes(name)) {
      throw new Error(`[prism] Circular registry dependency: ${[...path, name].join(" -> ")}.`);
    }
    if (order.includes(name)) return;
    const manifest = await registry.getManifest(name);
    for (const dependency of manifest.registryDependencies ?? []) {
      await visit(dependency, [...path, name]);
    }
    order.push(name);
  };
  await visit(component, []);
  return order;
}

/**
 * `--registry`, else prism.json's `registryPath`, else the bundled registry.
 * Checked here, before anything is fetched: a URL may use plain http only
 * to a loopback host, and a path can't be a network share, unless
 * `allowInsecureRegistry`.
 */
export function resolveRegistryPath(
  options: { registry?: string; allowInsecureRegistry?: boolean },
  config: PrismConfig,
): string {
  const location = options.registry ?? config.registryPath ?? defaultRegistryPath();
  if (isRegistryUrl(location)) parseRegistryUrl(location, options.allowInsecureRegistry);
  else assertLocalRegistryPath(location, options.allowInsecureRegistry);
  return location;
}

/** Every component a run installs, each after its dependencies, mapped to the requested component that needs it first. */
async function installOrder(
  components: string[],
  registryPath: string,
  allowInsecure = false,
): Promise<Map<string, string>> {
  const requiredBy = new Map<string, string>();
  for (const component of components) {
    for (const name of await resolveInstallOrder(component, registryPath, allowInsecure)) {
      if (!requiredBy.has(name)) requiredBy.set(name, component);
    }
  }
  return requiredBy;
}

export async function addCommand(components: string[], options: AddOptions) {
  // Names become paths and URLs: refuse a bad one before anything else
  for (const name of components) assertComponentName(name);
  const config = await loadConfig();
  const styling = styleTarget(config, options.style);
  const registryPath = resolveRegistryPath(options, config);
  const allowInsecure = options.allowInsecureRegistry === true;
  const context = {
    framework: config.framework,
    styling,
    registryPath,
    allowInsecureRegistry: allowInsecure,
    componentsPath: config.componentsPath,
  };

  const order = await installOrder(components, registryPath, allowInsecure);
  const installed = new Set(config.components ?? []);
  const requested = new Set(components);
  // Dependencies already in the project are kept as they are: they may have
  // been customized. `prism sync` regenerates everything.
  const kept = new Set([...order.keys()].filter((name) => !requested.has(name) && installed.has(name)));
  // React Native: refuse before anything is written, dependencies included
  if (config.framework === "react-native") {
    const written = [...order.keys()].filter((name) => !kept.has(name));
    for (const warning of await assertNativeInstallable(written, registryPath, allowInsecure)) {
      console.warn(`⚠ ${warning}`);
    }
  }

  // Every recipe is read and compiled before the first file is written
  const writers = await prepareAll(
    [...order.keys()].filter((name) => !kept.has(name)),
    context,
  );

  const added = new Set<string>();
  for (const [name, component] of order) {
    if (kept.has(name)) {
      console.log(
        `• Kept your existing ${name} (required by ${component}). ${component} uses it as it is in your project; run \`prism add ${name}\` to regenerate it from the registry.`,
      );
      continue;
    }
    await writers.get(name)!();
    await recordInstalledComponent(name);
    added.add(name);
    console.log(
      name === component
        ? `✓ Added ${component} (${config.framework} / ${styling})`
        : `✓ Added ${name} (required by ${component})`,
    );
  }
  if (styling !== "native") await warnMissingStylesheetImports(styling);
  if (options.checkRuntime !== false && added.size > 0) await warnOutdatedRuntimePackages(config.framework);

  if (config.framework !== "react-native" && options.style && options.style !== config.styling) {
    console.log(
      `  Note: prism.json still uses "${config.styling}". Run \`prism sync --style ${options.style}\` to switch the whole project.`,
    );
  }
}
