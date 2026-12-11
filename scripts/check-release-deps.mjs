// Checks that what a release needs from other Prism packages exists in the
// versions npm users will actually get. Run after `pnpm build`, before
// publishing (CI build job and `pnpm release`).
//
// 1. Package -> internal dependency: every named import a package's dist makes
//    from another @defied package exists in the lowest version its packed
//    range allows (e.g. prism-react ^0.2.1 importing measureCollapse, which
//    prism-core first exported in 0.2.2).
// 2. CLI templates -> runtime packages: `prism init` installs each runtime
//    package at ^<workspace version>; every import the registry templates make
//    and every token their recipes reference must exist in that version.
//
// A version already on npm is checked against the npm tarball, never the
// local build: changes since that release don't reach users until the
// package is bumped. An unpublished version is checked against the local
// build (it ships in the same release).
import { execFileSync } from "node:child_process";
import { existsSync, mkdtempSync, readdirSync, readFileSync, rmSync, statSync } from "node:fs";
import os from "node:os";
import path from "node:path";

const root = path.resolve(import.meta.dirname, "..");
const shell = process.platform === "win32";
const readJson = (file) => JSON.parse(readFileSync(file, "utf8"));
const tmp = mkdtempSync(path.join(os.tmpdir(), "prism-release-deps-"));

/** Publishable workspace packages by name. */
const workspace = new Map(
  readdirSync(path.join(root, "packages"))
    .map((dir) => path.join(root, "packages", dir))
    .filter((dir) => existsSync(path.join(dir, "package.json")))
    .map((dir) => ({ dir, manifest: readJson(path.join(dir, "package.json")) }))
    .filter(({ manifest }) => !manifest.private)
    .map((pkg) => [pkg.manifest.name, pkg]),
);

const publishedCache = new Map();
function publishedVersions(name) {
  if (!publishedCache.has(name)) {
    let versions = [];
    try {
      const out = execFileSync("npm", ["view", name, "versions", "--json"], { encoding: "utf8", shell, stdio: ["ignore", "pipe", "ignore"] });
      versions = [JSON.parse(out)].flat();
    } catch {
      versions = []; // never published (npm view exits non-zero on E404)
    }
    publishedCache.set(name, versions);
  }
  return publishedCache.get(name);
}

/** Directory holding `name@version` as users get it, and where it came from. */
const sourceCache = new Map();
function packageSource(name, version) {
  const key = `${name}@${version}`;
  if (sourceCache.has(key)) return sourceCache.get(key);
  const local = workspace.get(name);
  let source;
  if (publishedVersions(name).includes(version)) {
    const out = mkdtempSync(path.join(tmp, "npm-"));
    execFileSync("npm", ["pack", key, "--pack-destination", out], { cwd: out, shell, stdio: "ignore" });
    const tarball = readdirSync(out).find((f) => f.endsWith(".tgz"));
    execFileSync("tar", ["-xzf", tarball], { cwd: out });
    const dir = path.join(out, "package");
    source = { dir, exportsMap: readJson(path.join(dir, "package.json")).exports, origin: `npm ${key}` };
  } else if (local && local.manifest.version === version) {
    const { manifest } = local;
    source = { dir: local.dir, exportsMap: manifest.publishConfig?.exports ?? manifest.exports, origin: `local ${key} (unpublished)` };
  } else {
    throw new Error(`${key} is neither on npm nor the workspace version (${local?.manifest.version ?? "not in workspace"})`);
  }
  sourceCache.set(key, source);
  return source;
}

/** Lowest version a range allows. Only the forms this repo publishes. */
function minVersion(range) {
  const match = /^(?:\^|~|>=)?\s*(\d+\.\d+\.\d+(?:-[\w.]+)?)$/.exec(range.trim());
  if (!match) throw new Error(`unsupported version range "${range}"`);
  return match[1];
}

/** The range pnpm writes into the packed manifest for a workspace: protocol. */
function packedRange(spec, depName) {
  if (!spec.startsWith("workspace:")) return spec;
  const version = workspace.get(depName)?.manifest.version;
  const rest = spec.slice("workspace:".length);
  return rest === "^" || rest === "~" ? `${rest}${version}` : rest === "*" ? version : rest;
}

/** Entry file for a subpath ("." or "./tailwind") from an exports map. */
function entryFile({ dir, exportsMap }, subpath) {
  const pick = (target) => (typeof target === "string" ? target : target?.import ?? target?.default);
  for (const [key, target] of Object.entries(exportsMap ?? {})) {
    if (key === subpath) return path.join(dir, pick(target));
    const [prefix, suffix = ""] = key.split("*");
    if (key.includes("*") && subpath.startsWith(prefix) && subpath.endsWith(suffix)) {
      const star = subpath.slice(prefix.length, subpath.length - suffix.length);
      return path.join(dir, pick(target).replace("*", star));
    }
  }
  return null;
}

/** Names a module exports, following relative `export * from` / `export {} from`. */
function exportedNames(file, seen = new Set()) {
  if (!file || seen.has(file) || !existsSync(file)) return new Set();
  seen.add(file);
  const code = readFileSync(file, "utf8");
  const names = new Set();
  for (const [, list] of code.matchAll(/export\s*\{([^}]*)\}/g)) {
    for (const spec of list.split(",").map((s) => s.trim()).filter(Boolean)) {
      names.add(spec.replace(/^type\s+/, "").split(/\s+as\s+/).pop().trim());
    }
  }
  for (const [, name] of code.matchAll(/export\s+(?:async\s+)?(?:function\*?|const|let|var|class)\s+([\w$]+)/g)) names.add(name);
  for (const [, rel] of code.matchAll(/export\s*\*\s*from\s*["'](\.[^"']+)["']/g)) {
    for (const name of exportedNames(path.resolve(path.dirname(file), rel), seen)) names.add(name);
  }
  return names;
}

/** Value imports from @defied packages: [{ pkg, subpath, names }]. Type-only imports are skipped. */
function defiedImports(code) {
  const imports = [];
  const pattern = /import\s+(type\s+)?(?:[\w$]+\s*,\s*)?\{([^}]*)\}\s*from\s*["'](@defied\/[\w-]+)(\/[^"']*)?["']/g;
  for (const [, typeOnly, list, pkg, sub] of code.matchAll(pattern)) {
    if (typeOnly) continue;
    const names = list
      .split(",")
      .map((s) => s.trim())
      .filter((s) => s && !s.startsWith("type "))
      .map((s) => s.split(/\s+as\s+/)[0].trim());
    if (names.length) imports.push({ pkg, subpath: sub ? `.${sub}` : ".", names });
  }
  return imports;
}

const filesUnder = (dir, test) =>
  !existsSync(dir)
    ? []
    : readdirSync(dir).flatMap((entry) => {
        const full = path.join(dir, entry);
        return statSync(full).isDirectory() ? filesUnder(full, test) : test(full) ? [full] : [];
      });

const failures = [];

/** Check `imports` (from `consumer`) against `pkg@version`. */
function checkImports(consumer, imports, versionOf) {
  for (const { pkg, subpath, names } of imports) {
    const version = versionOf(pkg);
    if (!version) continue; // not a declared runtime dependency (e.g. bundled)
    const source = packageSource(pkg, version);
    const exported = exportedNames(entryFile(source, subpath));
    const missing = names.filter((n) => !exported.has(n));
    if (missing.length) {
      failures.push(`${consumer} imports { ${missing.join(", ")} } from "${pkg}${subpath.slice(1)}", missing in ${source.origin}`);
    }
  }
}

// 1. Packages -> internal dependencies
for (const [name, { dir, manifest }] of workspace) {
  const deps = { ...manifest.peerDependencies, ...manifest.dependencies };
  const internal = Object.fromEntries(
    Object.entries(deps).filter(([dep]) => workspace.has(dep)).map(([dep, spec]) => [dep, minVersion(packedRange(spec, dep))]),
  );
  if (!Object.keys(internal).length) continue;
  const imports = filesUnder(path.join(dir, "dist"), (f) => f.endsWith(".js")).flatMap((f) => defiedImports(readFileSync(f, "utf8")));
  checkImports(`${name}@${manifest.version}`, imports, (pkg) => internal[pkg]);
}

// 2. CLI templates -> runtime packages at the floors `prism init` installs
const cli = workspace.get("@defied/prism-cli");
const floors = Object.fromEntries(
  ["@defied/prism-tokens", "@defied/prism-core", "@defied/prism-react", "@defied/prism-vue", "@defied/prism-react-native"].map((n) => [n, workspace.get(n).manifest.version]),
);
const registry = path.join(root, "packages", "core", "components");
for (const file of filesUnder(registry, (f) => f.includes(`${path.sep}templates${path.sep}`))) {
  const label = `${cli.manifest.name}@${cli.manifest.version} template ${path.relative(registry, file).split(path.sep).join("/")}`;
  checkImports(label, defiedImports(readFileSync(file, "utf8")), (pkg) => floors[pkg]);
}

const tokens = packageSource("@defied/prism-tokens", floors["@defied/prism-tokens"]);
const tokenCss = readFileSync(path.join(tokens.dir, "dist", "tokens.css"), "utf8");
const tokenRefs = new Set(
  filesUnder(registry, (f) => f.endsWith("recipe.json")).flatMap((f) =>
    [...readFileSync(f, "utf8").matchAll(/\{([a-z]+(?:\.[\w-]+)+)\}/g)].map((m) => m[1]),
  ),
);
const missingTokens = [...tokenRefs].filter((ref) => !tokenCss.includes(`--prism-${ref.replace(/\./g, "-")}:`));
if (missingTokens.length) {
  failures.push(`registry recipes reference tokens missing from ${tokens.origin} tokens.css: ${missingTokens.join(", ")}`);
}

// Keyframes recipes animate with ship in tokens.css too: CSS strings
// (`animation: prism-slide-in 300ms …`) and structured values ({"keyframes": "spin"})
const keyframeRefs = new Set(
  filesUnder(registry, (f) => f.endsWith("recipe.json")).flatMap((f) => {
    const json = readFileSync(f, "utf8");
    const css = [...json.matchAll(/"animation(?:Name)?":\s*"([^"]+)"/g)].flatMap((m) =>
      [...m[1].matchAll(/(?<![\w-])prism-[a-z0-9-]+/g)].map((k) => k[0]),
    );
    const structured = [...json.matchAll(/"keyframes":\s*"([a-z0-9-]+)"/g)].map((m) => `prism-${m[1]}`);
    return [...css, ...structured];
  }),
);
const missingKeyframes = [...keyframeRefs].filter((name) => !tokenCss.includes(`@keyframes ${name} {`));
if (missingKeyframes.length) {
  failures.push(`registry recipes animate with keyframes missing from ${tokens.origin} tokens.css: ${missingKeyframes.join(", ")}`);
}

rmSync(tmp, { recursive: true, force: true });
if (failures.length) {
  console.error(`✗ Release dependency check failed. Bump (or publish first) the package each line names:\n  ${failures.join("\n  ")}`);
  process.exit(1);
}
console.log(`✓ Release dependencies: internal imports and template floors (${Object.entries(floors).map(([n, v]) => `${n.replace("@defied/", "")} ${v}`).join(", ")}) resolve`);
