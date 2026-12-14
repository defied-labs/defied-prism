import { loadConfig, recordInstalledComponent, saveConfig, styleTarget } from "../config/loadConfig";
import type { Styling } from "../config/types";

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

  if (config.framework !== "react-native" && options.style && options.style !== config.styling) {
    const previous = config.styling;
    await saveConfig({ ...config, styling: options.style });
    console.log(
      `✓ Switched styling in prism.json: ${previous} -> ${options.style}`,
    );
  }

  console.log(
    `Syncing ${components.length} component(s) with styling="${styling}"…\n`,
  );

  if (components.length === 0) {
    console.log("No installed components to sync.");

    return;
  }

  let succeeded = 0;

  let failed = 0;

  for (const component of components) {
    try {
      const usedStyling = await regenerateComponent(component, {
        framework: config.framework,
        styling,
        registryPath,
        allowInsecureRegistry: allowInsecure,
        componentsPath: config.componentsPath,
      });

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

  console.log(`\nSync complete: ${succeeded} ok, ${failed} failed.`);

  if (failed > 0) process.exitCode = 1;

  if (succeeded > 0) {
    if (styling !== "native") await warnMissingStylesheetImports(styling);
    await warnOutdatedRuntimePackages(config.framework);
  }
}
