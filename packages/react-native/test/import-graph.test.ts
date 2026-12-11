/**
 * Everything Metro bundles for a native app: this runtime, the DOM-free
 * `@defied/prism-react/native` entry, and every React Native template with
 * what it imports (a component's behavior from `@defied/prism-core/components/*`). Walks the real import graph from the
 * source, so pulling in the core root barrel (DOM helpers, tailwind-merge),
 * a DOM module or a Node builtin fails here instead of on a device.
 */
import { existsSync, readdirSync, readFileSync, statSync } from "node:fs";
import { dirname, join, relative, resolve } from "node:path";
import ts from "typescript";
import { describe, expect, it } from "vitest";

const PACKAGES = resolve(__dirname, "../..");

/** The workspace entries a native bundle may use, resolved through each package's real exports */
const ALLOWED = ["@defied/prism-core/styles", "@defied/prism-core/machine", "@defied/prism-tokens", "@defied/prism-react/native"];
const DIRS: Record<string, string> = { "@defied/prism-core": "core", "@defied/prism-tokens": "tokens", "@defied/prism-react": "react" };

/** A component's behavior entry: DOM-free by contract, checked by walking it */
const BEHAVIOR = /^@defied\/prism-core\/components\/[a-z][a-z0-9-]*$/;

function exportPath(spec: string): string {
  const name = Object.keys(DIRS).find((n) => spec === n || spec.startsWith(`${n}/`))!;
  const pkg = JSON.parse(readFileSync(resolve(PACKAGES, DIRS[name]!, "package.json"), "utf8")) as { exports: Record<string, string> };
  const subpath = `.${spec.slice(name.length)}`;
  // "./components/*" -> "./components/*/index.ts"
  const pattern = Object.keys(pkg.exports).find((k) => k.endsWith("/*") && subpath.startsWith(k.slice(0, -1)));
  const target = pkg.exports[subpath] ?? (pattern && pkg.exports[pattern]!.replace("*", subpath.slice(pattern.length - 1)));
  if (!target) throw new Error(`${name} doesn't export ${spec}`);
  return join(DIRS[name]!, target);
}

const WORKSPACE: Record<string, string> = {
  ...Object.fromEntries(ALLOWED.map((spec) => [spec, exportPath(spec)])),
  // What a template imports the runtime as
  "@defied/prism-react-native": "react-native/src/index.ts",
};
const workspacePath = (spec: string) => WORKSPACE[spec] ?? (BEHAVIOR.test(spec) ? exportPath(spec) : undefined);

/** Every React Native template the registry ships */
const TEMPLATES = readdirSync(resolve(PACKAGES, "core/components"), { withFileTypes: true })
  .filter((d) => d.isDirectory())
  .flatMap((d) => {
    const dir = resolve(PACKAGES, "core/components", d.name, "templates/react-native");
    return existsSync(dir) ? readdirSync(dir).map((f) => relative(PACKAGES, join(dir, f)).replaceAll("\\", "/")) : [];
  });
/** What a native bundle may import from outside the workspace */
const EXTERNAL = new Set(["react", "react/jsx-runtime", "react-native"]);

function resolveRelative(from: string, spec: string): string {
  const base = resolve(dirname(from), spec);
  const found = [base, `${base}.ts`, `${base}.tsx`, join(base, "index.ts")].find((p) => existsSync(p) && statSync(p).isFile());
  if (!found) throw new Error(`Can't resolve ${spec} from ${from}`);
  return found;
}

/** TypeScript's own scanner: no false hits from strings or comments */
function imports(file: string): string[] {
  return ts.preProcessFile(readFileSync(file, "utf8"), true, true).importedFiles.map((f) => f.fileName);
}

function walk(entry: string) {
  const files = new Set<string>();
  const external = new Set<string>();
  const queue = [resolve(PACKAGES, entry)];
  while (queue.length) {
    const file = queue.pop()!;
    if (files.has(file)) continue;
    files.add(file);
    for (const spec of imports(file)) {
      if (spec.startsWith(".")) queue.push(resolveRelative(file, spec));
      else if (workspacePath(spec)) queue.push(resolve(PACKAGES, workspacePath(spec)!));
      else external.add(spec);
    }
  }
  return { files: [...files].map((f) => relative(PACKAGES, f).replaceAll("\\", "/")), external: [...external] };
}

describe.each(["react-native/src/index.ts", "react/src/native.ts", ...TEMPLATES])("native bundle from %s", (entry) => {
  const graph = walk(entry);

  it("imports nothing outside react, react-native and DOM-free workspace entries", () => {
    expect(graph.external.filter((spec) => !EXTERNAL.has(spec))).toEqual([]);
  });

  it("reaches no DOM module and no file that touches the DOM or Node", () => {
    expect(graph.files.filter((f) => f.startsWith("core/dom/"))).toEqual([]);
    const touching = graph.files.filter((f) =>
      /\b(document|window|navigator|localStorage|sessionStorage)\.|from\s+["']node:/.test(readFileSync(resolve(PACKAGES, f), "utf8")),
    );
    expect(touching).toEqual([]);
  });
});

it("actually walks: reaches the workspace entries and sees the barrel import the web entry makes", () => {
  expect(walk("react-native/src/index.ts").files).toEqual(
    expect.arrayContaining(["core/styles/resolve.ts", "tokens/src/native.ts", "react-native/src/motion-plan.ts"]),
  );
  expect(walk("react/src/native.ts").files).toContain("core/machine/Machine.ts");
  // Templates are walked, through the runtime and their component's behavior
  expect(TEMPLATES).toEqual(expect.arrayContaining(["core/components/button/templates/react-native/Button.tsx"]));
  expect(walk("core/components/button/templates/react-native/Button.tsx").files).toEqual(
    expect.arrayContaining(["core/components/button/index.ts", "core/components/button/button.machine.ts", "react-native/src/keyframes.ts"]),
  );
  // The web entry may use the barrel; the same walker must see it there
  expect(walk("react/src/index.ts").external).toContain("@defied/prism-core");
});
