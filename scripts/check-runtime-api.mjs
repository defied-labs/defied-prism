// Runtime API compatibility guard.
//
// `prism add` copies component source into user projects, and those copies
// never update. Every symbol a released template imports from a runtime
// package (@defied/prism-core, -react, -vue, -react-native, -tokens) is
// therefore public API forever: removing or renaming it breaks installed
// components on the user's next `npm update`.
//
// scripts/runtime-api.lock.json is the append-only record of that API: the
// union of every (specifier, name) any released template, or the CLI code
// that writes into user projects, has imported. This script:
//   1. fails if a locked name is no longer exported by the built workspace
//      package (values: from both the runtime entry and the .d.ts as a value;
//      types: from the .d.ts), or a locked specifier no longer resolves
//      through the package's published `exports` map;
//   2. fails if the current templates import something the lock doesn't
//      record, so every addition to the public API is explicit.
//
// Usage (after building the runtime packages):
//   node scripts/check-runtime-api.mjs                  check
//   node scripts/check-runtime-api.mjs --update         record new imports (only ever adds)
//   node scripts/check-runtime-api.mjs --seed-published also record what every published
//                                                       @defied/prism-cli version's templates import
//   --root <dir> / --lock <file>                        check another tree (tests)
//
// Removing a lock entry is a deliberate manual edit, allowed only in a major
// release of the package that drops the export, with a migration note in its
// changeset telling users which installed components to re-add.
import { execFileSync } from "node:child_process";
import { existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import os from "node:os";
import path from "node:path";
import { parseArgs } from "node:util";
import { collectUsage, filesUnder } from "./runtime-api/extract.mjs";
import { exportTables, resolveEntry, workspacePackages } from "./runtime-api/exports.mjs";

const POLICY = [
  "Append-only record of the runtime API installed components depend on: every (specifier, name) a released",
  "registry template (or the CLI code that writes into user projects) imports. Copies of templates in user",
  "projects never update, so each entry must stay exported by the runtime package for good.",
  "Checked by scripts/check-runtime-api.mjs (pnpm check:runtime-api; part of pnpm release).",
  "Add entries with `node scripts/check-runtime-api.mjs --update` (it never removes anything).",
  "Remove an entry only by hand, only in a MAJOR release of the package that drops the export, with a",
  "migration note in that release's changeset naming the affected components.",
  "`values` must be runtime exports (and value exports in the .d.ts); `types` must be exported by the .d.ts.",
  "An entry with empty lists still has to resolve through the package's exports map (side-effect/namespace imports).",
];

const { values: args } = parseArgs({
  options: {
    update: { type: "boolean", default: false },
    "seed-published": { type: "boolean", default: false },
    root: { type: "string" },
    lock: { type: "string" },
  },
});
const root = path.resolve(args.root ?? path.join(import.meta.dirname, ".."));
const lockFile = path.resolve(args.lock ?? path.join(root, "scripts", "runtime-api.lock.json"));
const shell = process.platform === "win32";

/** Lock file -> Map<specifier, { values: Set, types: Set }>. */
function readLock() {
  if (!existsSync(lockFile)) return new Map();
  const { modules } = JSON.parse(readFileSync(lockFile, "utf8"));
  return new Map(
    Object.entries(modules ?? {}).map(([spec, e]) => [spec, { values: new Set(e.values ?? []), types: new Set(e.types ?? []) }]),
  );
}

function writeLock(lock) {
  const modules = Object.fromEntries(
    [...lock.keys()].sort().map((spec) => {
      const { values, types } = lock.get(spec);
      return [spec, { values: [...values].sort(), types: [...types].filter((t) => !values.has(t)).sort() }];
    }),
  );
  writeFileSync(lockFile, `${JSON.stringify({ $comment: POLICY, modules }, null, 2)}\n`);
}

/** New usage merged over the lock; nothing is ever dropped. */
function merge(lock, usage) {
  const out = new Map([...lock].map(([spec, e]) => [spec, { values: new Set(e.values), types: new Set(e.types) }]));
  for (const [spec, { values, types }] of usage) {
    const entry = out.get(spec) ?? { values: new Set(), types: new Set() };
    out.set(spec, { values: new Set([...entry.values, ...values]), types: new Set([...entry.types, ...types]) });
  }
  return out;
}

/** Pairs in `usage` the lock doesn't record. A value import of a locked type is new. */
function unlocked(lock, usage) {
  const out = [];
  for (const [spec, { values, types }] of usage) {
    const entry = lock.get(spec);
    if (!entry) out.push(`"${spec}"`);
    for (const n of values) if (!entry?.values.has(n)) out.push(`${n} from "${spec}"`);
    for (const n of types) if (!entry?.values.has(n) && !entry?.types.has(n)) out.push(`type ${n} from "${spec}"`);
  }
  return out;
}

/** Locked pairs the built workspace packages no longer provide. */
function missingExports(lock) {
  const packages = workspacePackages(root);
  const entries = new Map([...lock.keys()].map((spec) => [spec, resolveEntry(packages, spec)]));
  const files = [...entries.values()].flatMap((e) => [e.js, e.dts].filter(Boolean));
  const tables = exportTables(files);
  const failures = [];
  for (const [spec, entry] of entries) {
    if (entry.error) {
      failures.push(entry.error);
      continue;
    }
    const { values, types } = lock.get(spec);
    if (entry.file && (values.size || types.size)) {
      failures.push(`"${spec}" is a ${path.extname(entry.file)} file but the lock records named imports from it`);
      continue;
    }
    if (!entry.js) continue;
    const js = tables.get(entry.js);
    const dts = entry.dts ? tables.get(entry.dts) : null;
    for (const n of values) {
      if (!js.values.has(n)) failures.push(`${n} from "${spec}": not exported at runtime (${path.basename(entry.js)})`);
      else if (dts && !dts.values.has(n)) failures.push(`${n} from "${spec}": not a value export in ${path.basename(entry.dts)}`);
    }
    for (const n of types) {
      if (dts && !dts.types.has(n)) failures.push(`type ${n} from "${spec}": not exported by ${path.basename(entry.dts)}`);
    }
  }
  return failures;
}

function currentUsage() {
  return collectUsage({
    componentsDir: path.join(root, "packages", "core", "components"),
    injectorFiles: filesUnder(path.join(root, "packages", "cli", "src"), (f) => /\.tsx?$/.test(f)),
  });
}

/** Usage of every published @defied/prism-cli: its bundled registry templates and dist code. */
function publishedUsage() {
  const versions = [JSON.parse(execFileSync("npm", ["view", "@defied/prism-cli", "versions", "--json"], { encoding: "utf8", shell }))].flat();
  const tmp = mkdtempSync(path.join(os.tmpdir(), "prism-runtime-api-"));
  try {
    return versions.map((version) => {
      const out = mkdtempSync(path.join(tmp, "cli-"));
      execFileSync("npm", ["pack", `@defied/prism-cli@${version}`, "--pack-destination", out], { cwd: out, shell, stdio: "ignore" });
      execFileSync("tar", ["-xzf", `defied-prism-cli-${version}.tgz`], { cwd: out });
      const pkg = path.join(out, "package");
      const usage = collectUsage({ componentsDir: pkg, injectorFiles: filesUnder(path.join(pkg, "dist"), (f) => f.endsWith(".js")) });
      return { version, usage };
    });
  } finally {
    rmSync(tmp, { recursive: true, force: true });
  }
}

const count = (lock) => [...lock.values()].reduce((n, e) => n + e.values.size + e.types.size, 0);

function main() {
  let lock = readLock();
  const usage = currentUsage();
  if (args["seed-published"]) {
    for (const published of publishedUsage()) {
      const added = unlocked(merge(lock, usage), published.usage);
      console.log(`@defied/prism-cli@${published.version} (${count(published.usage)} imports): ${added.length ? `not in current templates: ${added.join(", ")}` : "nothing beyond current templates"}`);
      lock = merge(lock, published.usage);
    }
  }
  if (args.update || args["seed-published"]) {
    const before = count(lock);
    lock = merge(lock, usage);
    writeLock(lock);
    console.log(`Recorded ${count(lock) - before} new import(s); ${count(lock)} locked in ${path.relative(root, lockFile)}`);
  }

  const failures = [];
  const fresh = unlocked(lock, usage);
  if (fresh.length) failures.push(`Templates import runtime API the lock doesn't record (run with --update to record new imports):\n    ${fresh.join("\n    ")}`);
  const missing = missingExports(lock);
  if (missing.length) failures.push(`Locked runtime API is no longer exported (installed components would break; restore the export, or see the lock's policy):\n    ${missing.join("\n    ")}`);

  if (failures.length) {
    console.error(`✗ Runtime API check failed.\n  ${failures.join("\n  ")}`);
    process.exit(1);
  }
  console.log(`✓ Runtime API: ${count(lock)} locked imports across ${lock.size} specifiers are exported; templates import nothing unlocked`);
}

main();
