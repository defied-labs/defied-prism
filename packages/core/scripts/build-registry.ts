import { readdir, readFile, writeFile } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

import { classifyRecipe, flattenRecipe } from "@defied/prism-style-engine";
import { recipeJsonSchema } from "@defied/prism-style-engine/schema";

const componentsDir = path.resolve(
  path.dirname(fileURLToPath(import.meta.url)),
  "../components",
);
const args = process.argv.slice(2);
const check = args.includes("--check");
const only = new Set(args.filter((a) => !a.startsWith("--")));

const stale: string[] = [];

/**
 * Components with a web vs native parity test (ADR-0001 D8 V9) in the
 * conformance suite, which CI runs; a test there keeps this list equal to
 * the parity test files.
 */
const parityTested: ReadonlySet<string> = new Set(
  JSON.parse(
    await readFile(path.resolve(componentsDir, "../../conformance/parity.json"), "utf8"),
  ).components,
);

/**
 * Every workspace package by name with its version. The Prism packages a
 * manifest names get ^<this version>: the range `prism init` installs and
 * the floor the CLI's runtime check enforces (runtime-versions.config.ts).
 */
const packagesDir = path.resolve(componentsDir, "../..");
const workspaceVersions = new Map<string, string>();
for (const entry of await readdir(packagesDir, { withFileTypes: true })) {
  if (!entry.isDirectory()) continue;
  const pkg = await readFile(path.join(packagesDir, entry.name, "package.json"), "utf8").catch(() => null);
  if (pkg === null) continue;
  const { name, version } = JSON.parse(pkg) as { name?: string; version?: string };
  if (name && version) workspaceVersions.set(name, version);
}

type VersionedEntry = { package: string; version: string };

/** `entries` with each @defied package at ^<workspace version>; throws on one the workspace lacks. */
function withWorkspaceRanges<T extends VersionedEntry>(entries: T[], component: string): T[] {
  return entries.map((entry) => {
    if (!entry.package.startsWith("@defied/")) return entry;
    const version = workspaceVersions.get(entry.package);
    if (!version) {
      throw new Error(`${component}/manifest.json names ${entry.package}, which isn't a workspace package.`);
    }
    return { ...entry, version: `^${version}` };
  });
}

/** Write `content` to `file` unless it's unchanged; in --check mode, record it as stale. */
async function emit(file: string, content: string, label: string) {
  const existing = await readFile(file, "utf8").catch(() => null);
  if (existing?.replace(/\r\n/g, "\n") === content) return;
  if (check) {
    stale.push(path.relative(process.cwd(), file));
  } else {
    await writeFile(file, content, "utf8");
    console.log(`✓ ${label}`);
  }
}

for (const entry of await readdir(componentsDir, { withFileTypes: true })) {
  if (!entry.isDirectory() || (only.size > 0 && !only.has(entry.name)))
    continue;

  const dir = path.join(componentsDir, entry.name);
  const mod = await import(pathToFileURL(path.join(dir, "recipe.ts")).href);
  const recipe = mod.default;

  // Compiling validates tokens, states and property ownership; fail the build early.
  const { tokens } = flattenRecipe(recipe);
  await emit(
    path.join(dir, "recipe.json"),
    JSON.stringify(recipe, null, 2) + "\n",
    `${entry.name}/recipe.json`,
  );

  // The manifest's token list is derived from the recipe, never hand-written
  const manifestPath = path.join(dir, "manifest.json");
  const manifest = JSON.parse(await readFile(manifestPath, "utf8"));
  manifest.tokens = tokens.map((name) => ({ name, required: true }));
  // So is its native portability (ADR-0001 D5): which declarations block a
  // native target, and what native renders without
  // A fully portable component is "ready" only once its parity test runs in CI,
  // "unverified" until then.
  manifest.portability = classifyRecipe(recipe, { parity: parityTested.has(entry.name) });
  // And the Prism package ranges, from the workspace versions
  manifest.dependencies = withWorkspaceRanges(manifest.dependencies, entry.name);
  manifest.compatibility.frameworks = manifest.compatibility.frameworks.map(
    (target: { runtimeVersion: VersionedEntry; dependencies: VersionedEntry[] }) => ({
      ...target,
      runtimeVersion: withWorkspaceRanges([target.runtimeVersion], entry.name)[0],
      dependencies: withWorkspaceRanges(target.dependencies, entry.name),
    }),
  );
  await emit(
    manifestPath,
    JSON.stringify(manifest, null, 2) + "\n",
    `${entry.name}/manifest.json tokens, portability, runtime ranges`,
  );
}

// The recipe contract, published as @defied/prism-core/recipe.schema.json
if (only.size === 0) {
  await emit(
    path.resolve(componentsDir, "../recipe.schema.json"),
    `${JSON.stringify(recipeJsonSchema(), null, 2)}\n`,
    "recipe.schema.json",
  );
}

if (stale.length > 0) {
  console.error(
    `Stale registry output (run \`pnpm --filter @defied/prism-core build:registry\`):\n  ${stale.join("\n  ")}`,
  );
  process.exit(1);
}
