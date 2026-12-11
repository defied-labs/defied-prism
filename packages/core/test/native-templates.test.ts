/**
 * ADR-0001 §9.1 / gate 1 V4: React Native templates hold no design values.
 * Every slot's look comes from the resolver, so a template that hardcodes a
 * color, length, duration, easing or layout keyword, styles an element
 * itself, or renders a raw primitive (bypassing Slot and PrismText) fails.
 *
 * A guard against honest mistakes, not an evaluator: `Number("8")` gets
 * past it. Values a template legitimately computes (a variant passed
 * through, geometry from a measurement) are identifiers, never literals,
 * so style keys are only flagged with a literal value.
 */
import { readdirSync, readFileSync } from "node:fs";
import path from "node:path";
import ts from "typescript";
import { describe, expect, it } from "vitest";

const COMPONENTS = path.resolve(__dirname, "../components");

const COLOR = /^#[0-9a-f]{3,8}$|^(rgba?|hsla?|hwb|lab|lch|oklab|oklch|color|color-mix)\(/i;
const NAMED_COLOR =
  /^(transparent|black|white|red|green|blue|yellow|orange|purple|pink|gray|grey|silver|maroon|navy|teal|olive|lime|aqua|cyan|magenta|fuchsia|brown|gold|indigo|violet|currentcolor)$/i;
const LENGTH = /^-?\d*\.?\d+(px|rem|em|dp|pt|vh|vw|vmin|vmax|%|deg)$/i;
const DURATION = /^\d*\.?\d+m?s$/i;
const EASING = /^(cubic-bezier\(|steps\(|ease(-in|-out|-in-out)?$)/i;
const TOKEN = /^\{[a-z]+(\.[a-z0-9-]+)+\}$/;
/** A unit or color function right after a substitution: `${n}px`, `rgb(${r}…` */
const UNIT_AFTER = /^(px|rem|em|dp|pt|%|deg|m?s)\b/i;
const COLOR_BEFORE = /(#|\b(rgba?|hsla?|oklch|color-mix)\()$/i;

/** The only modules a template imports from */
const MODULES = new Set(["react", "react-native", "@defied/prism-react/native", "@defied/prism-react-native"]);
/** A component's behavior (its machine and events): DOM-free, shared with the web template */
const BEHAVIOR = /^@defied\/prism-core\/components\/[a-z][a-z0-9-]*$/;
/** Values a template may take from react-native; types are always fine */
const RN_VALUES = new Set(["Platform", "AccessibilityInfo", "I18nManager"]);
/** Literal JSX attributes that aren't design: semantics, counts, timings of gestures */
const LITERAL_ATTRIBUTE = /^(aria-|accessibility|testID$|nativeID$|role$|numberOfLines$|maxLength$|delay|hitSlop$)/;
/** Keys that only make sense as style, and JSX props that are style */
const STYLE_KEY =
  /^(color|backgroundColor|opacity|transform|elevation|zIndex|overflow|display|position|top|right|bottom|left|start|end|inset\w*|width|height|aspectRatio|(min|max)(Width|Height)|gap|rowGap|columnGap|padding\w*|margin\w*|border\w*|flex\w*|align\w*|justifyContent|font\w*|lineHeight|letterSpacing|text\w*|shadow\w*|boxShadow|outline\w*|tintColor|duration|easing)$/;
const STYLE_PROP = /(^style$|Style$|Color$)/;

function keyName(name: ts.PropertyName, sf: ts.SourceFile): string {
  if (ts.isComputedPropertyName(name)) {
    const e = name.expression;
    return ts.isStringLiteralLike(e) ? e.text : e.getText(sf);
  }
  return ts.isStringLiteralLike(name) || ts.isNumericLiteral(name) ? name.text : name.getText(sf);
}

const isLiteral = (e: ts.Expression) =>
  ts.isStringLiteralLike(e) || ts.isNumericLiteral(e) || ts.isTemplateExpression(e) || ts.isPrefixUnaryExpression(e);

function inType(node: ts.Node): boolean {
  for (let p = node.parent; p; p = p.parent) if (ts.isTypeNode(p)) return true;
  return false;
}

function inAllowedAttribute(node: ts.Node): boolean {
  for (let p = node.parent; p; p = p.parent) {
    if (ts.isJsxAttribute(p)) return LITERAL_ATTRIBUTE.test(p.name.getText());
    if (ts.isJsxElement(p) || ts.isJsxSelfClosingElement(p) || ts.isBlock(p)) return false;
  }
  return false;
}

function checkString(text: string): string | undefined {
  const t = text.trim();
  if (COLOR.test(t) || NAMED_COLOR.test(t)) return `color "${t}"`;
  if (LENGTH.test(t)) return `length "${t}"`;
  if (DURATION.test(t)) return `duration "${t}"`;
  if (EASING.test(t)) return `easing "${t}"`;
  if (TOKEN.test(t)) return `token "${t}"`;
  return undefined;
}

function checkImport(node: ts.ImportDeclaration | ts.ExportDeclaration, at: (n: ts.Node, w: string) => void) {
  const spec = node.moduleSpecifier;
  if (!spec || !ts.isStringLiteral(spec)) return;
  const from = spec.text;
  if (ts.isExportDeclaration(node)) return at(node, `re-export from "${from}"`);
  if (!MODULES.has(from) && !BEHAVIOR.test(from) && !from.startsWith("./")) return at(node, `import from "${from}"`);
  if (from !== "react-native") return;
  const clause = node.importClause;
  if (!clause || clause.isTypeOnly) return;
  if (clause.name) at(clause, "default import of react-native");
  const bindings = clause.namedBindings;
  if (bindings && ts.isNamespaceImport(bindings)) return at(bindings, "namespace import of react-native");
  for (const el of bindings && ts.isNamedImports(bindings) ? bindings.elements : []) {
    const name = (el.propertyName ?? el.name).text;
    if (!el.isTypeOnly && !RN_VALUES.has(name)) at(el, `raw primitive ${el.name.text}`);
  }
}

function scanTemplate(file: string, source: string): string[] {
  // The injected recipe is the one place design values belong
  const code = source.split("{{STYLE_SLOTS}}").join("{} as never");
  const sf = ts.createSourceFile(file, code, ts.ScriptTarget.Latest, true, ts.ScriptKind.TSX);
  const found: string[] = [];
  const at = (node: ts.Node, what: string) => {
    const { line } = sf.getLineAndCharacterOfPosition(node.getStart(sf));
    found.push(`${path.basename(file)}:${line + 1} ${what}`);
  };

  const visit = (node: ts.Node) => {
    if (ts.isImportDeclaration(node) || ts.isExportDeclaration(node)) checkImport(node, at);
    else if (ts.isCallExpression(node) && ts.isIdentifier(node.expression) && node.expression.text === "require") {
      at(node, "require()");
    } else if (ts.isStringLiteralLike(node) && !inType(node) && !ts.isImportDeclaration(node.parent)) {
      const hit = checkString(node.text);
      if (hit && !inAllowedAttribute(node)) at(node, hit);
    } else if (ts.isTemplateExpression(node)) {
      const parts = [node.head.text, ...node.templateSpans.map((s) => s.literal.text)];
      const unit = node.templateSpans.some((s) => UNIT_AFTER.test(s.literal.text));
      const color = parts.slice(0, -1).some((p) => COLOR_BEFORE.test(p));
      if (unit || color) at(node, "computed design value in a template string");
    } else if (ts.isNumericLiteral(node) || ts.isBigIntLiteral(node)) {
      const index = ts.isElementAccessExpression(node.parent) && node.parent.argumentExpression === node;
      if (!index && node.text !== "0" && node.text !== "1" && !inAllowedAttribute(node) && !inType(node)) {
        at(node, `number ${node.text}`);
      }
    } else if (ts.isJsxAttribute(node) && STYLE_PROP.test(node.name.getText())) {
      at(node, `${node.name.getText()} prop`);
    } else if (ts.isPropertyAssignment(node) && STYLE_KEY.test(keyName(node.name, sf)) && isLiteral(node.initializer)) {
      at(node, `style key ${keyName(node.name, sf)} with a literal`);
    }
    ts.forEachChild(node, visit);
  };
  visit(sf);
  return found;
}

function nativeTemplates(): { file: string; source: string }[] {
  const out: { file: string; source: string }[] = [];
  for (const component of readdirSync(COMPONENTS, { withFileTypes: true })) {
    if (!component.isDirectory()) continue;
    const dir = path.join(COMPONENTS, component.name, "templates", "react-native");
    let entries: string[] = [];
    try {
      entries = readdirSync(dir, { recursive: true }) as string[];
    } catch {
      continue;
    }
    for (const entry of entries.filter((e) => /\.(tsx?|jsx?)$/.test(e))) {
      const file = path.join(dir, entry);
      out.push({ file, source: readFileSync(file, "utf8") });
    }
  }
  return out;
}

describe("React Native templates hold no design values (V4)", () => {
  const templates = nativeTemplates();

  it("finds the templates to scan", () => {
    expect(templates.map((t) => path.relative(COMPONENTS, t.file).replaceAll("\\", "/")).sort()).toEqual([
      "button/templates/react-native/Button.tsx",
      "switch/templates/react-native/Switch.tsx",
    ]);
  });

  it.each(templates.map((t) => [path.relative(COMPONENTS, t.file), t] as const))("%s is clean", (_name, t) => {
    expect(scanTemplate(t.file, t.source)).toEqual([]);
  });
});

describe("the scan catches each kind of design value (negative controls)", () => {
  const scan = (code: string) => scanTemplate("Probe.tsx", code);

  it.each([
    ['const c = "#ff0000";', 'color "#ff0000"'],
    ['const c = "rgb(0 0 0)";', 'color "rgb(0 0 0)"'],
    ['const c = "red";', 'color "red"'],
    ['const c = "transparent";', 'color "transparent"'],
    ['const w = "12px";', 'length "12px"'],
    ['const w = "12PX";', 'length "12PX"'],
    ['const w = "1.5rem";', 'length "1.5rem"'],
    ['const d = "150ms";', 'duration "150ms"'],
    ['const e = "cubic-bezier(0.2, 0, 0, 1)";', "easing"],
    ['const e = "ease-in-out";', 'easing "ease-in-out"'],
    ['const t = "{color.primary}";', 'token "{color.primary}"'],
    ['const t = "{color.fg.muted}";', 'token "{color.fg.muted}"'],
    ["const w = `${n}px`;", "computed design value in a template string"],
    ["const c = `rgb(${r}, 0, 0)`;", "computed design value in a template string"],
    ["const n = 8;", "number 8"],
    ["const n = 8n;", "number 8"],
    ["const el = <Slot name='a' style={x} />;", "style prop"],
    ["const el = <Slot name='a' thumbColor={x} />;", "thumbColor prop"],
    ["const s = { backgroundColor: x ?? 'x' + 'y', width: 'auto' };", "style key width with a literal"],
    ['const s = { "position": "absolute" };', "style key position with a literal"],
    ['const s = { ["alignItems"]: "center" };', "style key alignItems with a literal"],
    ["const s = { paddingHorizontal: -4 };", "style key paddingHorizontal with a literal"],
    ['import { Text } from "react-native";', "raw primitive Text"],
    ['import { StyleSheet as S } from "react-native";', "raw primitive S"],
    ['import { useColorScheme } from "react-native";', "raw primitive useColorScheme"],
    ['import * as RN from "react-native";', "namespace import of react-native"],
    ['import RN from "react-native";', "default import of react-native"],
    ['import Animated from "react-native-reanimated";', 'import from "react-native-reanimated"'],
    // Core's root and its style helpers are the web's; only a component's behavior is shared
    ['import { slotClass } from "@defied/prism-core";', 'import from "@defied/prism-core"'],
    ['import { x } from "@defied/prism-core/components/button/templates";', 'import from "@defied/prism-core/components/button/templates"'],
    ['export { View } from "react-native";', 're-export from "react-native"'],
    ['const { View } = require("react-native");', "require()"],
  ])("%s", (code, expected) => {
    const found = scan(code);
    expect(found.some((f) => f.endsWith(expected) || f.includes(` ${expected}`)), found.join("\n") || "nothing found").toBe(true);
  });

  it("allows what a template legitimately does", () => {
    expect(
      scan(`import type { View } from "react-native";
import { type GestureResponderEvent, Platform } from "react-native";
import { useMemo } from "react";
import { Slot } from "@defied/prism-react-native";
import { buttonMachineDefinition, ButtonEvents } from "@defied/prism-core/components/button";
import { Thumb } from "./Thumb";
type Size = "sm" | "md";
const recipe = {{STYLE_SLOTS}};
const first = list[0] ?? list[1] ?? list[2];
const variants = useMemo(() => ({ gap, padding, size }), [gap, padding, size]);
setSize({ width: layout.width, height: layout.height });
const el = <Slot name="root" role="slider" aria-valuemax={100} aria-valuetext="50%" numberOfLines={2} delayLongPress={500} />;`),
    ).toEqual([]);
  });
});
