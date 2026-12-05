/**
 * Stamps `metadata.since` on every component manifest that doesn't have one
 * with the CLI version being released. Run by the root `version` script
 * right after `changeset version`.
 */
import { readdir, readFile, writeFile } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";

import { stampSince } from "./component-since-lib";

const coreDir = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const componentsDir = path.join(coreDir, "components");

async function cliVersion(): Promise<string> {
  const file = path.resolve(coreDir, "../cli/package.json");
  const { version } = JSON.parse(await readFile(file, "utf8")) as { version?: string };
  if (!version) throw new Error(`[prism] No version in ${file}`);
  return version;
}

/** Stamps one manifest; returns its component name if it changed. */
async function stampManifest(name: string, version: string): Promise<string | undefined> {
  const file = path.join(componentsDir, name, "manifest.json");
  const manifest = JSON.parse(await readFile(file, "utf8"));
  const stamped = stampSince(manifest, version);
  if (stamped === manifest) return undefined;
  await writeFile(file, `${JSON.stringify(stamped, null, 2)}\n`, "utf8");
  return name;
}

const version = await cliVersion();
const entries = await readdir(componentsDir, { withFileTypes: true });
const stamped = (
  await Promise.all(entries.filter((e) => e.isDirectory()).map((e) => stampManifest(e.name, version)))
).filter(Boolean);

console.log(
  stamped.length === 0
    ? "metadata.since: every component already stamped"
    : `✓ metadata.since = ${version}: ${stamped.join(", ")}`,
);
