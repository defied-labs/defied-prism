import fs from "node:fs/promises";

import { FRAMEWORKS, STYLINGS, type PrismConfig, type Styling, type StyleTarget } from "./types";

const isOneOf = <T extends string>(values: readonly T[], value: unknown): value is T =>
  typeof value === "string" && (values as readonly string[]).includes(value);

/** prism.json is hand-editable: check what the commands branch on. */
export function validateConfig(data: unknown): PrismConfig {
  if (typeof data !== "object" || data === null || Array.isArray(data)) {
    throw new Error("[prism] prism.json must be a JSON object.");
  }
  const config = data as Record<string, unknown>;
  if (!isOneOf(FRAMEWORKS, config.framework)) {
    throw new Error(
      `[prism] prism.json: "framework" must be one of ${FRAMEWORKS.join(", ")}, got ${JSON.stringify(config.framework)}.`,
    );
  }
  if (config.framework === "react-native") {
    if (config.styling !== undefined) {
      throw new Error(
        `[prism] prism.json: React Native has no "styling" (components carry their recipe); remove it.`,
      );
    }
  } else if (!isOneOf(STYLINGS, config.styling)) {
    throw new Error(
      `[prism] prism.json: "styling" must be one of ${STYLINGS.join(", ")}, got ${JSON.stringify(config.styling)}.`,
    );
  }
  if (typeof config.componentsPath !== "string" || config.componentsPath.trim() === "") {
    throw new Error(`[prism] prism.json: "componentsPath" must be a non-empty string.`);
  }
  if (config.registryPath !== undefined && (typeof config.registryPath !== "string" || config.registryPath === "")) {
    throw new Error(`[prism] prism.json: "registryPath" must be a non-empty string when set.`);
  }
  const { components } = config;
  if (components !== undefined && (!Array.isArray(components) || components.some((c) => typeof c !== "string"))) {
    throw new Error(`[prism] prism.json: "components" must be an array of component names.`);
  }
  return data as PrismConfig;
}

export async function loadConfig(): Promise<PrismConfig> {
  const raw = await fs.readFile("prism.json", "utf-8");

  return validateConfig(JSON.parse(raw));
}

/**
 * The style target for a run: the project's styling, or `--style` for web;
 * always the native recipe for React Native, where `--style` is an error.
 */
export function styleTarget(config: PrismConfig, override?: Styling): StyleTarget {
  if (config.framework === "react-native") {
    if (override) {
      throw new Error(
        '[prism] --style doesn\'t apply to React Native (prism.json "framework"): components are styled from their recipe at runtime.',
      );
    }
    return "native";
  }
  return override ?? config.styling;
}

export async function saveConfig(config: PrismConfig): Promise<void> {
  await fs.writeFile("prism.json", JSON.stringify(config, null, 2) + "\n");
}

export async function recordInstalledComponent(name: string): Promise<void> {
  const config = await loadConfig();

  const components = new Set(config.components ?? []);

  components.add(name);

  await saveConfig({ ...config, components: Array.from(components) });
}
