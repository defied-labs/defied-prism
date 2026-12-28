import fs from "node:fs/promises";
import os from "node:os";
import path from "node:path";

import type { Generator } from "./Generator";
import type { ComponentFile, ComponentManifest } from "../registry/ComponentManifest";
import type { RegistryClient } from "../registry/RegistryClient";
import { ManifestValidator } from "../registry/ManifestValidator";
import { STYLINGS, type Styling, type StyleTarget } from "../config/types";
import type { Framework } from "../registry/ComponentManifest";

export interface GeneratorOptions {
  styling: StyleTarget;
  /** JS expression for the template's StyleSlots object (React Native: its NativeRecipe). */
  slotsExpression: string;
  /** Stylesheet contents for css-modules / css. */
  styleFile: string | null;
  componentsPath: string;
}

/**
 * Placeholder every component template must contain. It is replaced by a
 * JavaScript *expression* (a StyleSlots object), so templates use it bare:
 *
 *   const slots: StyleSlots = {{STYLE_SLOTS}};
 */
const PLACEHOLDER = "{{STYLE_SLOTS}}";

/** A relative path inside the components directory; registries may be remote. */
function safeDestination(destination: string, component: string): string {
  const normalized = path.normalize(destination);
  if (
    path.isAbsolute(normalized) ||
    normalized.split(/[\\/]/).includes("..")
  ) {
    throw new Error(
      `[prism] Component "${component}" declares an unsafe destination: "${destination}".`,
    );
  }
  return normalized;
}

function stylesheetName(componentName: string, styling: StyleTarget): string | null {
  switch (styling) {
    case "css-modules":
      return `${componentName}.module.css`;
    case "css":
      return `${componentName}.css`;
    default:
      return null;
  }
}

/** The import a component generated for `styling` gets; native components get none. */
function styleImport(componentName: string, styling: StyleTarget): string | null {
  switch (styling) {
    case "css-modules":
      return `import styles from "./${stylesheetName(componentName, styling)}";`;
    case "css":
      return `import "./${stylesheetName(componentName, styling)}";`;
    case "tailwind":
      return `import { tailwindSlots } from "@defied/prism-core/tailwind";`;
    case "native":
      return null;
  }
}

/**
 * Whether `source` has the import `styling` generates and no other target's.
 * Ignores what a formatter changes: spacing, quotes, the semicolon.
 */
function isGeneratedFor(source: string, componentName: string, styling: Styling): boolean {
  const normalize = (code: string) => code.replace(/\s+/g, "").replaceAll("'", '"').replace(/;$/, "");
  const code = normalize(source);
  return STYLINGS.every(
    (target) => code.includes(normalize(styleImport(componentName, target)!)) === (target === styling),
  );
}

/** Compound Vue components keep their slots in one file; the rest import it. */
function hasStyleSlots(file: ComponentFile, raw: string): boolean {
  return (file.type ?? "component") === "component" && raw.includes(PLACEHOLDER);
}

/**
 * The stylesheets in `componentsPath` that `styling` generated for a component;
 * none for Tailwind. One counts only if the file on disk that would import it
 * was generated for `styling`: a user's own stylesheet can have the same name.
 */
export async function findGeneratedStylesheets(
  manifest: ComponentManifest,
  framework: Framework,
  styling: Styling,
  registry: RegistryClient,
  componentsPath: string,
): Promise<string[]> {
  const component = manifest.metadata.name;
  const files = manifest.compatibility.frameworks.find((f) => f.framework === framework)?.files ?? [];
  const destinations = files.map((file) => safeDestination(file.destination, component));
  const found: string[] = [];
  for (const [index, file] of files.entries()) {
    const destination = destinations[index]!;
    const { dir, name } = path.parse(destination);
    const stylesheet = stylesheetName(name, styling);
    if (!stylesheet || !hasStyleSlots(file, await registry.getFile(component, file.source))) continue;
    const target = path.join(dir, stylesheet);
    // Shipped by the registry as a file of its own: every target writes it
    if (destinations.includes(target)) continue;
    const source = await readIfExists(path.join(componentsPath, destination));
    if (source !== null && isGeneratedFor(source, name, styling)) found.push(path.join(componentsPath, target));
  }
  return found;
}

async function readIfExists(file: string): Promise<string | null> {
  try {
    return await fs.readFile(file, "utf8");
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code === "ENOENT") return null;
    throw error;
  }
}

/**
 * Writes a component's templates for one framework, with the compiled styles
 * injected. Templates are plain source files (`.tsx`, `.vue`); only the
 * placeholder and the stylesheet import differ between targets, and inside a
 * Vue SFC the `<script setup>` imports are found the same way as in a module.
 */
export class TemplateGenerator implements Generator {
  constructor(
    private framework: Framework,
    private registry: RegistryClient,
    private options: GeneratorOptions,
  ) {}

  async generate(manifest: ComponentManifest): Promise<void> {
    const validManifest = ManifestValidator.validate(manifest);

    const entry = validManifest.compatibility.frameworks.find(
      (f) => f.framework === this.framework,
    );

    if (
      !entry ||
      !Array.isArray(entry.files) ||
      entry.files.length === 0
    ) {
      throw new Error(
        `[prism] Component "${validManifest.metadata.name}" does not declare valid files for framework "${this.framework}".`,
      );
    }

    // Stage everything first so a failure never leaves half-written output.
    const stagingDir = await fs.mkdtemp(
      path.join(os.tmpdir(), `prism-gen-${validManifest.metadata.name}-`),
    );

    try {
      let injected = 0;
      for (const file of entry.files) {
        const destination = safeDestination(file.destination, validManifest.metadata.name);
        const raw = await this.registry.getFile(
          validManifest.metadata.name,
          file.source,
        );
        const hasSlots = hasStyleSlots(file, raw);
        const baseName = path.parse(destination).name;
        const content = hasSlots ? this.injectStyles(raw, baseName) : raw;
        await this.stage(stagingDir, destination, content);

        const stylesheet = stylesheetName(baseName, this.options.styling);
        if (hasSlots && stylesheet) {
          if (this.options.styleFile === null) {
            throw new Error(
              `[prism] ${this.options.styling} generation for "${baseName}" produced no stylesheet.`,
            );
          }
          await this.stage(
            stagingDir,
            path.join(path.dirname(destination), stylesheet),
            this.options.styleFile,
          );
        }
        if (hasSlots) injected++;
      }

      if (injected === 0) {
        throw new Error(
          `[prism] Template for component "${validManifest.metadata.name}" is missing required style placeholders: ${PLACEHOLDER}.`,
        );
      }

      await fs.cp(stagingDir, this.options.componentsPath, { recursive: true });
    } finally {
      await fs.rm(stagingDir, { recursive: true, force: true });
    }
  }

  private async stage(stagingDir: string, destination: string, content: string) {
    const target = path.join(stagingDir, destination);
    await fs.mkdir(path.dirname(target), { recursive: true });
    await fs.writeFile(target, content, "utf8");
  }

  private injectStyles(content: string, componentName: string): string {
    if (!content.includes(PLACEHOLDER)) {
      throw new Error(
        `[prism] Template for component "${componentName}" is missing required style placeholders: ${PLACEHOLDER}.`,
      );
    }

    // The native recipe is a literal: nothing to import
    const statement = styleImport(componentName, this.options.styling);
    const withImport = statement ? this.addImport(content, `${statement}\n`) : content;

    return withImport.split(PLACEHOLDER).join(this.options.slotsExpression);
  }

  /** Insert after the last top-level import. */
  private addImport(content: string, importStatement: string): string {
    if (content.includes(importStatement.trim())) return content;

    const imports = [...content.matchAll(/^import[\s\S]*?from\s+["'][^"']+["'];?\r?\n/gm)];
    const last = imports.at(-1);
    if (last?.index !== undefined) {
      const at = last.index + last[0].length;
      return content.slice(0, at) + importStatement + content.slice(at);
    }
    // Directives ("use client") must stay the first statement
    const directive = content.match(/^\s*["']use (?:client|server)["'];?[^\S\r\n]*\r?\n/);
    if (directive) {
      const at = directive[0].length;
      return content.slice(0, at) + importStatement + content.slice(at);
    }
    return importStatement + content;
  }
}
