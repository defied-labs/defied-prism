import { readFileSync } from "node:fs";
import path from "node:path";

/** Runtime packages the generated components import, by workspace folder. */
const RUNTIME_PACKAGES = {
  "@defied/prism-tokens": "tokens",
  "@defied/prism-core": "core",
  "@defied/prism-react": "react",
  "@defied/prism-vue": "vue",
  "@defied/prism-react-native": "react-native",
} as const;

/**
 * The workspace version of each runtime package at build time: the oldest
 * release the registry templates shipped in this CLI are known to work with.
 * Injected as `__PRISM_RUNTIME_VERSIONS__` by tsup and vitest.
 */
export function runtimeVersions(): Record<keyof typeof RUNTIME_PACKAGES, string> {
  const versions = Object.entries(RUNTIME_PACKAGES).map(([name, dir]) => {
    const manifest = JSON.parse(readFileSync(path.resolve(import.meta.dirname, "..", dir, "package.json"), "utf8"));
    return [name, manifest.version as string] as const;
  });
  return Object.fromEntries(versions) as Record<keyof typeof RUNTIME_PACKAGES, string>;
}

export const runtimeVersionsDefine = () => ({
  __PRISM_RUNTIME_VERSIONS__: JSON.stringify(runtimeVersions()),
});
