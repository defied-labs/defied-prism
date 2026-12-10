import type { PrismConfig } from "./config/types";

declare const __PRISM_RUNTIME_VERSIONS__: Record<string, string> | undefined;

/**
 * Oldest version of each runtime package this CLI's templates work with:
 * the workspace versions at build time (see runtime-versions.config.ts).
 * Read lazily: scripts that import CLI source without the build-time
 * define (e.g. apps/web snippets via tsx) can load this module.
 */
function runtimeVersions(): Readonly<Record<string, string>> {
  if (typeof __PRISM_RUNTIME_VERSIONS__ === "undefined") {
    throw new Error("[prism] Runtime package versions weren't injected at build time (__PRISM_RUNTIME_VERSIONS__).");
  }
  return __PRISM_RUNTIME_VERSIONS__;
}

/**
 * Runtime packages generated components import, for a framework. React
 * Native templates also use the React hooks (`@defied/prism-react/native`).
 */
export function runtimePackageNames(framework: PrismConfig["framework"]): string[] {
  const adapters =
    framework === "react-native" ? ["@defied/prism-react-native", "@defied/prism-react"] : [`@defied/prism-${framework}`];
  return ["@defied/prism-tokens", ...adapters, "@defied/prism-core"];
}

export function runtimeFloor(name: string): string {
  const version = runtimeVersions()[name];
  if (!version) throw new Error(`[prism] No build-time version recorded for ${name}.`);
  return version;
}

/** Numeric x.y.z comparison; prerelease tags sort below their release. */
export function compareVersions(a: string, b: string): number {
  const parse = (v: string) => {
    const [core = "", pre] = v.split("-", 2);
    return { parts: core.split(".").map((n) => Number.parseInt(n, 10) || 0), pre };
  };
  const x = parse(a);
  const y = parse(b);
  for (let i = 0; i < 3; i++) {
    const diff = (x.parts[i] ?? 0) - (y.parts[i] ?? 0);
    if (diff !== 0) return Math.sign(diff);
  }
  if (x.pre === y.pre) return 0;
  if (x.pre === undefined) return 1;
  if (y.pre === undefined) return -1;
  return x.pre < y.pre ? -1 : 1;
}
