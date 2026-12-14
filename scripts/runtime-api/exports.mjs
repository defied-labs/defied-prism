// What the built workspace packages export, read the way a consumer's
// toolchain reads them: the published `exports` map (publishConfig.exports),
// the runtime entry (`import`) for values and the declaration entry (`types`)
// for values and types. Exports are resolved with the TypeScript checker, so
// `export *`, `export { x as y }` and chunked tsup output are followed.
import { existsSync, readdirSync, readFileSync } from "node:fs";
import path from "node:path";
import ts from "typescript";
import { splitSpecifier } from "./extract.mjs";

const readJson = (file) => JSON.parse(readFileSync(file, "utf8"));

/** Workspace packages by name: { dir, manifest, exportsMap }. */
export function workspacePackages(root) {
  const packagesDir = path.join(root, "packages");
  return new Map(
    readdirSync(packagesDir)
      .map((dir) => path.join(packagesDir, dir))
      .filter((dir) => existsSync(path.join(dir, "package.json")))
      .map((dir) => {
        const manifest = readJson(path.join(dir, "package.json"));
        return [manifest.name, { dir, manifest, exportsMap: manifest.publishConfig?.exports ?? manifest.exports }];
      }),
  );
}

function matchExport(exportsMap, subpath) {
  for (const [key, target] of Object.entries(exportsMap ?? {})) {
    if (key === subpath) return { target, star: null };
    const [prefix, suffix = ""] = key.split("*");
    if (key.includes("*") && subpath.startsWith(prefix) && subpath.endsWith(suffix) && subpath.length >= key.length - 1) {
      return { target, star: subpath.slice(prefix.length, subpath.length - suffix.length) };
    }
  }
  return null;
}

/** { js, dts, file } entry files for a specifier, or an error string. */
export function resolveEntry(packages, specifier) {
  const { pkg, subpath } = splitSpecifier(specifier);
  const local = packages.get(pkg);
  if (!local) return { error: `package ${pkg} is not in the workspace` };
  if (local.manifest.private) return { error: `${pkg} is private (never published)` };
  const match = matchExport(local.exportsMap, subpath);
  if (!match) return { error: `"${subpath}" is not in ${pkg}'s exports map` };
  const fill = (rel) => (rel ? path.join(local.dir, match.star === null ? rel : rel.replaceAll("*", match.star)) : null);
  const { target } = match;
  const entry =
    typeof target === "string"
      ? { file: fill(target) }
      : { js: fill(target.import ?? target.default), dts: fill(target.types) };
  const missing = [entry.file, entry.js, entry.dts].filter((f) => f && !existsSync(f));
  if (missing.length) {
    return { error: `${specifier} resolves to ${missing.map((f) => path.relative(local.dir, f)).join(", ")}, which doesn't exist (run the package build first)` };
  }
  return entry;
}

/**
 * Export tables for many entry files at once.
 * Returns Map<file, { values: Set, types: Set }>: in a .d.ts, `values` are
 * exports with a value meaning and `types` every export; in a .js, both are
 * the runtime exports.
 */
export function exportTables(files) {
  const program = ts.createProgram({
    rootNames: files,
    options: {
      allowJs: true,
      noEmit: true,
      skipLibCheck: true,
      target: ts.ScriptTarget.ES2022,
      module: ts.ModuleKind.ESNext,
      moduleResolution: ts.ModuleResolutionKind.Bundler,
      jsx: ts.JsxEmit.Preserve,
    },
  });
  const checker = program.getTypeChecker();
  const tables = new Map();
  for (const file of files) {
    const source = program.getSourceFile(file);
    const moduleSymbol = source && checker.getSymbolAtLocation(source);
    const values = new Set();
    const types = new Set();
    for (const exported of moduleSymbol ? checker.getExportsOfModule(moduleSymbol) : []) {
      const name = exported.escapedName.toString();
      const target = exported.flags & ts.SymbolFlags.Alias ? checker.getAliasedSymbol(exported) : exported;
      types.add(name);
      if (file.endsWith(".js") || target.flags & ts.SymbolFlags.Value) values.add(name);
    }
    tables.set(file, { values, types });
  }
  return tables;
}
