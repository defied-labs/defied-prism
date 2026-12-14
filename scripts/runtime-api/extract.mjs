// Finds what installed component code needs from the published runtime
// packages: every (specifier, name) a registry template imports or
// re-exports, plus the imports the CLI itself writes into user files
// (the Tailwind slots import it adds to templates, the stylesheet @imports).
//
// Parsed with the TypeScript compiler API; .vue files through
// @vue/compiler-sfc (their <script> and <script setup> blocks).
import { existsSync, readdirSync, readFileSync, statSync } from "node:fs";
import { createRequire } from "node:module";
import path from "node:path";
import ts from "typescript";

/** Specifiers that count as the runtime API. Private workspace packages (style-engine) never reach users. */
export const RUNTIME_PACKAGES = [
  "@defied/prism-core",
  "@defied/prism-react",
  "@defied/prism-vue",
  "@defied/prism-react-native",
  "@defied/prism-tokens",
];

/** "@defied/prism-core/machine" -> { pkg: "@defied/prism-core", subpath: "./machine" } */
export function splitSpecifier(specifier) {
  const [scope, name, ...rest] = specifier.split("/");
  return { pkg: `${scope}/${name}`, subpath: rest.length ? `./${rest.join("/")}` : "." };
}

const isRuntime = (specifier) => RUNTIME_PACKAGES.includes(splitSpecifier(specifier).pkg);

/** An empty usage set: { values, types } per specifier. Presence alone means "must resolve". */
export const emptyUsage = () => new Map();

function record(usage, specifier, kind, name) {
  if (!isRuntime(specifier)) return;
  if (!usage.has(specifier)) usage.set(specifier, { values: new Set(), types: new Set() });
  if (kind && name) usage.get(specifier)[kind].add(name);
}

const literalText = (node) => (node && ts.isStringLiteralLike(node) ? node.text : null);

function visitImport(node, usage) {
  const specifier = literalText(node.moduleSpecifier);
  if (!specifier) return;
  record(usage, specifier); // side-effect import / bare presence
  const clause = node.importClause;
  if (!clause) return;
  const clauseKind = clause.isTypeOnly ? "types" : "values";
  if (clause.name) record(usage, specifier, clauseKind, "default");
  const bindings = clause.namedBindings;
  if (bindings && ts.isNamedImports(bindings)) {
    for (const el of bindings.elements) {
      const kind = clause.isTypeOnly || el.isTypeOnly ? "types" : "values";
      record(usage, specifier, kind, (el.propertyName ?? el.name).text);
    }
  }
  // Namespace imports (`* as x`) only need the module to resolve.
}

function visitExport(node, usage) {
  const specifier = literalText(node.moduleSpecifier);
  if (!specifier) return;
  record(usage, specifier);
  const clause = node.exportClause;
  if (clause && ts.isNamedExports(clause)) {
    for (const el of clause.elements) {
      const kind = node.isTypeOnly || el.isTypeOnly ? "types" : "values";
      record(usage, specifier, kind, (el.propertyName ?? el.name).text);
    }
  }
}

/** Collects runtime imports from one parsed source file into `usage`. */
export function collectFromSource(sourceFile, usage) {
  const visit = (node) => {
    if (ts.isImportDeclaration(node)) visitImport(node, usage);
    else if (ts.isExportDeclaration(node)) visitExport(node, usage);
    else if (ts.isCallExpression(node) && node.expression.kind === ts.SyntaxKind.ImportKeyword) {
      const specifier = literalText(node.arguments[0]);
      if (specifier) record(usage, specifier);
    } else if (ts.isImportTypeNode(node) && ts.isLiteralTypeNode(node.argument)) {
      const specifier = literalText(node.argument.literal);
      if (specifier) {
        record(usage, specifier);
        if (node.qualifier) {
          let left = node.qualifier;
          while (ts.isQualifiedName(left)) left = left.left;
          record(usage, specifier, node.isTypeOf ? "values" : "types", left.text);
        }
      }
    }
    ts.forEachChild(node, visit);
  };
  visit(sourceFile);
  return usage;
}

const scriptKind = (file) => (file.endsWith(".tsx") || file.endsWith(".jsx") ? ts.ScriptKind.TSX : ts.ScriptKind.TS);

export function parseModule(fileName, code) {
  return ts.createSourceFile(fileName, code, ts.ScriptTarget.Latest, true, scriptKind(fileName));
}

let sfcCompiler;
function sfc() {
  if (!sfcCompiler) {
    // The checker's own workspace provides the parser: vue (a dependency of packages/vue) ships compiler-sfc.
    const require = createRequire(path.join(import.meta.dirname, "..", "..", "packages", "vue", "package.json"));
    sfcCompiler = require("vue/compiler-sfc");
  }
  return sfcCompiler;
}

/** Collects runtime imports from a template file (.ts/.tsx/.vue). Throws on unparseable files. */
export function collectFromFile(file, usage) {
  // `{{STYLE_SLOTS}}` stands where `prism add` writes an expression; any expression parses the same.
  const code = readFileSync(file, "utf8").replace(/\{\{[A-Z_]+\}\}/g, "null");
  if (!file.endsWith(".vue")) {
    const source = parseModule(file, code);
    if (source.parseDiagnostics?.length) {
      throw new Error(`${file}: ${ts.flattenDiagnosticMessageText(source.parseDiagnostics[0].messageText, "\n")}`);
    }
    return collectFromSource(source, usage);
  }
  const { descriptor, errors } = sfc().parse(code, { filename: file });
  if (errors.length) throw new Error(`${file}: ${errors[0].message ?? errors[0]}`);
  for (const block of [descriptor.script, descriptor.scriptSetup].filter(Boolean)) {
    const ext = block.lang === "tsx" || block.lang === "jsx" ? ".tsx" : ".ts";
    collectFromSource(parseModule(`${file}${ext}`, block.content), usage);
  }
  return usage;
}

/** Every string a module contains as a literal (string or template text). */
function stringLiterals(sourceFile) {
  const out = [];
  const visit = (node) => {
    if (ts.isStringLiteral(node) || ts.isNoSubstitutionTemplateLiteral(node)) out.push(node.text);
    else if (ts.isTemplateExpression(node)) {
      out.push(node.head.text, ...node.templateSpans.map((s) => s.literal.text));
    }
    ts.forEachChild(node, visit);
  };
  visit(sourceFile);
  return out;
}

/**
 * Imports the CLI writes into user code, found in its string literals:
 * JS import statements (parsed as modules) and CSS `@import "<runtime file>"`.
 */
export function collectInjected(file, usage) {
  const source = parseModule(file, readFileSync(file, "utf8"));
  for (const text of stringLiterals(source)) {
    if (!text.includes("@defied/")) continue;
    if (/^\s*(import|export)\s/m.test(text)) collectFromSource(parseModule("snippet.ts", text), usage);
    for (const [, specifier] of text.matchAll(/@import\s+["'](@defied\/[^"']+)["']/g)) record(usage, specifier);
  }
  return usage;
}

export const filesUnder = (dir, test) =>
  !existsSync(dir)
    ? []
    : readdirSync(dir).flatMap((entry) => {
        const full = path.join(dir, entry);
        return statSync(full).isDirectory() ? filesUnder(full, test) : test(full) ? [full] : [];
      });

const TEMPLATE_FILE = /\.(tsx?|vue)$/;
const inTemplates = (file) => file.split(path.sep).includes("templates") && TEMPLATE_FILE.test(file);

/**
 * Runtime API used by a registry (`componentsDir/<name>/templates/**`) and
 * the CLI code that writes into user projects (`injectorFiles`).
 */
export function collectUsage({ componentsDir, injectorFiles }) {
  const usage = emptyUsage();
  for (const file of filesUnder(componentsDir, inTemplates)) collectFromFile(file, usage);
  for (const file of injectorFiles) collectInjected(file, usage);
  return usage;
}
