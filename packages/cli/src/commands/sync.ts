import fs from "node:fs/promises";
import path from "node:path";

import { loadConfig, recordInstalledComponent, saveConfig, styleTarget } from "../config/loadConfig";
import type { Styling } from "../config/types";

import { findGeneratedStylesheets } from "../generators/TemplateGenerator";
import { createRegistryClient } from "../registry/RegistryClient";
import { assertComponentName } from "../registry/safety";
import { assertNativeInstallable, regenerateComponent, resolveInstallOrder, resolveRegistryPath } from "./add";
import { warnOutdatedRuntimePackages } from "./runtime-check";
import { warnMissingStylesheetImports } from "./stylesheet-check";

interface SyncOptions {
  style?: Styling;
  registry?: string;
  /** Allow a plain-http registry on a non-loopback host (--allow-insecure-registry). */
  allowInsecureRegistry?: boolean;
}

const displayPath = (file: string) => file.replaceAll(path.sep, "/");

/** Deletes `files` and returns those removed; one that can't be deleted is reported, not fatal. */
async function removeStylesheets(files: string[]): Promise<string[]> {
  const removed: string[] = [];
  for (const file of files) {
    try {
      await fs.rm(file);
      removed.push(file);
    } catch (error) {
      if ((error as NodeJS.ErrnoException).code === "ENOENT") continue;
      console.warn(`⚠ Couldn't remove ${displayPath(file)}, delete it yourself: ${error instanceof Error ? error.message : error}`);
    }
  }
  return removed;
}

function listRemoved(removed: string[], previous: Styling): void {
  if (removed.length === 0) return;
  console.log(`\nRemoved ${removed.length} stylesheet${removed.length === 1 ? "" : "s"} generated for ${previous}:`);
  for (const file of removed) console.log(`  ${displayPath(file)}`);
}

/** Saves the new styling, keeping what the run recorded in prism.json meanwhile. */
async function switchStyling(previous: Styling, next: Styling): Promise<void> {
  const config = await loadConfig();
  if (config.framework === "react-native") return;
  await saveConfig({ ...config, styling: next });
  console.log(`✓ Switched styling in prism.json: ${previous} -> ${next}`);
}

export async function syncCommand(options: SyncOptions) {
  const config = await loadConfig();

  const styling = styleTarget(config, options.style);

  const registryPath = resolveRegistryPath(options, config);
  const allowInsecure = options.allowInsecureRegistry === true;

  // Include registry dependencies a component gained since it was installed
  const installed = config.components ?? [];
  // Names become paths and URLs: refuse a bad one before fetching anything
  for (const name of installed) assertComponentName(name, "prism.json component");
  const components: string[] = [];
  for (const component of installed) {
    try {
      for (const name of await resolveInstallOrder(component, registryPath, allowInsecure)) {
        if (!components.includes(name)) components.push(name);
      }
    } catch {
      // Unknown to the registry: keep it so the loop below reports it
      if (!components.includes(component)) components.push(component);
    }
  }
  const added = components.filter((name) => !installed.includes(name));

  // React Native: a component whose dependency can't be generated would
  // import a file that doesn't exist, so check everything before writing
  if (config.framework === "react-native" && components.length > 0) {
    try {
      for (const warning of await assertNativeInstallable(components, registryPath, allowInsecure)) console.warn(`⚠ ${warning}`);
    } catch (error) {
      console.error(`✗ Nothing synced:\n${error instanceof Error ? error.message : error}`);
      process.exitCode = 1;
      return;
    }
  }

  // Set when the run switches styling. prism.json changes only once every
  // component synced: until then a rerun must know what it's switching from
  const change =
    config.framework !== "react-native" && options.style && options.style !== config.styling
      ? { previous: config.styling, next: options.style }
      : null;

  console.log(
    `Syncing ${components.length} component(s) with styling="${styling}"…\n`,
  );

  if (components.length === 0) {
    if (change) await switchStyling(change.previous, change.next);
    console.log("No installed components to sync.");

    return;
  }

  const registry = createRegistryClient(registryPath, { allowInsecure });

  let succeeded = 0;

  let failed = 0;

  const removed: string[] = [];

  for (const component of components) {
    try {
      // Looked up before regenerating, while the previous source is on disk
      const stale =
        change && installed.includes(component)
          ? await findGeneratedStylesheets(
              await registry.getManifest(component),
              config.framework,
              change.previous,
              registry,
              config.componentsPath,
            )
          : [];
      const usedStyling = await regenerateComponent(component, {
        framework: config.framework,
        styling,
        registryPath,
        allowInsecureRegistry: allowInsecure,
        componentsPath: config.componentsPath,
      });
      removed.push(...(await removeStylesheets(stale)));

      console.log(
        added.includes(component)
          ? `✓ Added ${component} (${usedStyling}, now required by an installed component)`
          : `✓ Synced ${component} (${usedStyling})`,
      );
      if (added.includes(component)) await recordInstalledComponent(component);

      succeeded++;
    } catch (error) {
      console.error(`✗ Failed to sync ${component}: ${error}`);

      failed++;
    }
  }

  if (change) listRemoved(removed, change.previous);

  console.log(`\nSync complete: ${succeeded} ok, ${failed} failed.`);

  if (change && failed === 0) await switchStyling(change.previous, change.next);
  else if (change) {
    console.log(`prism.json still uses "${change.previous}". Run \`prism sync --style ${change.next}\` again to finish switching.`);
  }

  if (failed > 0) process.exitCode = 1;

  if (succeeded > 0) {
    if (styling !== "native") await warnMissingStylesheetImports(styling);
    await warnOutdatedRuntimePackages(config.framework);
  }
}
