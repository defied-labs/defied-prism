import fs from "node:fs/promises";
import path from "node:path";

import type { PrismConfig } from "../config/types";
import { compareVersions, runtimeFloor, runtimePackageNames } from "../runtime-versions";

export interface OutdatedRuntimePackage {
  name: string;
  /** Installed version, or null when the package isn't installed. */
  installed: string | null;
  required: string;
}

/** Installed version, found the way Node resolves it: nearest node_modules upward. */
async function installedVersion(name: string, cwd: string): Promise<string | null> {
  let dir = path.resolve(cwd);
  while (true) {
    try {
      const manifest = JSON.parse(await fs.readFile(path.join(dir, "node_modules", name, "package.json"), "utf8"));
      return typeof manifest.version === "string" ? manifest.version : null;
    } catch {
      // not in this node_modules (or unreadable): keep walking up
    }
    const parent = path.dirname(dir);
    if (parent === dir) return null;
    dir = parent;
  }
}

/**
 * Runtime packages in the project older than this CLI's templates need:
 * a template can import an export, or reference a token, that an older
 * release doesn't have.
 */
export async function outdatedRuntimePackages(
  framework: PrismConfig["framework"],
  cwd = process.cwd(),
): Promise<OutdatedRuntimePackage[]> {
  const checked = await Promise.all(
    runtimePackageNames(framework).map(async (name) => ({
      name,
      installed: await installedVersion(name, cwd),
      required: runtimeFloor(name),
    })),
  );
  return checked.filter(({ installed, required }) => installed === null || compareVersions(installed, required) < 0);
}

export async function warnOutdatedRuntimePackages(framework: PrismConfig["framework"]) {
  const outdated = await outdatedRuntimePackages(framework);
  if (outdated.length === 0) return;
  const lines = outdated.map(({ name, installed, required }) =>
    `${name}: ${installed === null ? "not installed" : installed}, needs ${required} or later`,
  );
  const install = outdated.map(({ name, required }) => `${name}@^${required}`).join(" ");
  console.warn(
    `\n⚠ Generated components need newer Prism packages:\n  ${lines.join("\n  ")}\n  Run: npm install ${install}`,
  );
}
