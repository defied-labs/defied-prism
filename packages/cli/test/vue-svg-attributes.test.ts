/**
 * Vue writes attributes as they're spelled, unlike React, which maps
 * `strokeWidth` to `stroke-width`. A React-style name on an SVG element in a
 * Vue template becomes a literal attribute SVG ignores: the toast's and the
 * alert's close icon drew 1px square-capped strokes instead of 1.5px round
 * ones. Every Vue template must spell SVG presentation attributes in kebab case.
 */
import { readdirSync, readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { parse } from "vue/compiler-sfc";

const componentsDir = path.resolve(__dirname, "../../core/components");

/** SVG presentation attributes whose names have a dash (the ones React renames) */
const PRESENTATION = [
  "alignment-baseline", "baseline-shift", "clip-path", "clip-rule", "color-interpolation",
  "color-interpolation-filters", "dominant-baseline", "fill-opacity", "fill-rule", "flood-color",
  "flood-opacity", "font-family", "font-size", "font-size-adjust", "font-stretch", "font-style",
  "font-variant", "font-weight", "image-rendering", "letter-spacing", "lighting-color",
  "marker-end", "marker-mid", "marker-start", "paint-order", "pointer-events", "shape-rendering",
  "stop-color", "stop-opacity", "stroke-dasharray", "stroke-dashoffset", "stroke-linecap",
  "stroke-linejoin", "stroke-miterlimit", "stroke-opacity", "stroke-width", "text-anchor",
  "text-decoration", "text-rendering", "transform-origin", "unicode-bidi", "vector-effect",
  "word-spacing", "writing-mode",
];
const CAMEL = new Map(PRESENTATION.map((name) => [name.replace(/-([a-z])/g, (_, c: string) => c.toUpperCase()), name]));

interface TemplateNode {
  type: number;
  tag?: string;
  props?: { type: number; name: string; arg?: { content?: string } }[];
  children?: TemplateNode[];
}

/** "<file>: <tag> <name> (use <kebab-name>)" for each camelCase SVG attribute or binding */
function camelCaseSvgAttributes(file: string): string[] {
  const { descriptor, errors } = parse(readFileSync(file, "utf8"), { filename: file });
  if (errors.length) throw new Error(`${file}: ${errors.join("; ")}`);
  const found: string[] = [];
  const walk = (node: TemplateNode, inSvg: boolean) => {
    const svg = inSvg || node.tag === "svg";
    if (svg && node.type === 1) {
      for (const prop of node.props ?? []) {
        // 6: a static attribute; 7: a directive (`:stroke-width`, `v-bind:strokeWidth`)
        const name = prop.type === 6 ? prop.name : prop.name === "bind" ? prop.arg?.content : undefined;
        const kebab = name && CAMEL.get(name);
        if (kebab) found.push(`${path.relative(componentsDir, file)}: <${node.tag}> ${name} (use ${kebab})`);
      }
    }
    for (const child of node.children ?? []) walk(child, svg);
  };
  if (descriptor.template?.ast) walk(descriptor.template.ast as unknown as TemplateNode, false);
  return found;
}

const vueTemplates = readdirSync(componentsDir, { withFileTypes: true })
  .filter((entry) => entry.isDirectory())
  .flatMap((entry) => {
    const dir = path.join(componentsDir, entry.name, "templates", "vue");
    try {
      return readdirSync(dir)
        .filter((file) => file.endsWith(".vue"))
        .map((file) => path.join(dir, file));
    } catch {
      return [];
    }
  });

describe("Vue templates spell SVG attributes as SVG does", () => {
  it("finds the Vue templates", () => {
    expect(vueTemplates.length).toBeGreaterThan(40);
  });

  it("has no React-style camelCase SVG presentation attribute", () => {
    expect(vueTemplates.flatMap(camelCaseSvgAttributes)).toEqual([]);
  });

});
