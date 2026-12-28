/**
 * The generated components running in Chromium: focus, pointer, layout and
 * hydration, none of which jsdom implements (it ignores `inert`, has no
 * layout, and doesn't derive clicks from pointer events). Bundles the
 * components as the CLI wrote them into apps/web (React, Tailwind) and
 * apps/vue-demos (Vue, CSS Modules); CI fails if those copies drift.
 */
import { mkdtempSync, readdirSync, readFileSync, rmSync } from "node:fs";
import { join } from "node:path";
import { pathToFileURL } from "node:url";
import { buildTailwindCss, buildTokensCss } from "@defied/prism-tokens";
import { compile } from "@tailwindcss/node";
import vue from "@vitejs/plugin-vue";
import type { Browser, Page } from "playwright";
import { build, type InlineConfig, type Rollup } from "vite";

export type Framework = "react" | "vue";
export interface Rendered {
  html: string;
  /** Content the framework puts at the end of <body> (Vue's teleports) */
  body: string;
}
export interface App {
  js: string;
  css: string;
  render: (scene: string, strict?: boolean) => Promise<Rendered>;
  dispose: () => void;
}

const HERE = import.meta.dirname;
const WEB_COMPONENTS = join(HERE, "../../../../apps/web/src/components/ui");

const config = (): InlineConfig => ({
  configFile: false,
  root: join(HERE, "../.."),
  logLevel: "error",
  plugins: [vue()],
  esbuild: { jsx: "automatic" },
  // Development builds: StrictMode runs effects twice, and mismatches are reported
  mode: "development",
  define: { "process.env.NODE_ENV": '"development"' },
  resolve: { dedupe: ["react", "react-dom", "vue"] },
});

async function tailwindCss(): Promise<string> {
  const compiler = await compile(`@import "tailwindcss";\n${buildTailwindCss()}`, { base: HERE, onDependency() {} });
  const sources = readdirSync(WEB_COMPONENTS).map((file) => readFileSync(join(WEB_COMPONENTS, file), "utf8"));
  return compiler.build([...new Set(sources.join(" ").split(/[\s"'`]+/))]);
}

export async function bundle(framework: Framework): Promise<App> {
  const base = config();
  const client = (await build({
    ...base,
    build: {
      write: false,
      minify: false,
      cssCodeSplit: false,
      rollupOptions: { input: join(HERE, `client.${framework}.ts`), output: { format: "iife" } },
    },
  })) as Rollup.RollupOutput;
  const js = client.output.find((file) => file.type === "chunk")!.code;
  const own = client.output.flatMap((file) => (file.type === "asset" && file.fileName.endsWith(".css") ? [String(file.source)] : []));

  // Inside the package, so the server bundle's external imports resolve
  const outDir = mkdtempSync(join(HERE, "../../node_modules/.behavior-"));
  await build({
    ...base,
    build: { ssr: join(HERE, `server.${framework}.${framework === "react" ? "tsx" : "ts"}`), outDir, rollupOptions: { output: { entryFileNames: "server.mjs" } } },
    ssr: { noExternal: [/^@defied\//] },
  });
  const server = (await import(/* @vite-ignore */ pathToFileURL(join(outDir, "server.mjs")).href)) as Pick<App, "render">;
  return {
    js,
    css: [buildTokensCss(), ...(framework === "react" ? [await tailwindCss()] : []), ...own].join("\n"),
    render: server.render,
    dispose: () => rmSync(outDir, { recursive: true, force: true }),
  };
}

export interface OpenOptions {
  strict?: boolean;
  /** Hydrate this server-rendered markup instead of rendering from scratch */
  server?: Rendered;
  /** The visitor's clock */
  now?: string;
  /** Inline style of the box around a popup scene */
  place?: string;
  /** Play animations; otherwise they end at once, so tests don't wait for them */
  motion?: boolean;
  dir?: "rtl";
  viewport?: { width: number; height: number };
}

/** A page (600x400 unless told otherwise) showing `scene`; `errors` collects everything it reports. */
export async function open(browser: Browser, app: App, scene: string, options: OpenOptions = {}): Promise<{ page: Page; errors: string[] }> {
  const page = await browser.newPage({ viewport: options.viewport ?? { width: 600, height: 400 } });
  page.setDefaultTimeout(5_000);
  const errors: string[] = [];
  page.on("pageerror", (error) => errors.push(error.message));
  page.on("console", (message) => {
    if (message.type() === "error" || /\[Vue warn\]/.test(message.text())) errors.push(message.text());
  });
  await page.emulateMedia({ reducedMotion: options.motion ? "no-preference" : "reduce" });
  if (options.now) await page.clock.setFixedTime(new Date(options.now));
  const { html, body } = options.server ?? { html: "", body: "" };
  await page.setContent(
    `<!doctype html><html lang="en" dir="${options.dir ?? "ltr"}"><head><style>${app.css}</style></head><body style="margin:0"><div id="root">${html}</div>${body}</body></html>`,
  );
  await page.addScriptTag({ content: app.js });
  await page.evaluate(
    ([name, mountOptions]) => {
      const { mount } = window as unknown as { mount: (root: Element, name: string, options: object) => void };
      mount(document.getElementById("root")!, name, mountOptions);
    },
    [scene, { strict: options.strict, hydrate: Boolean(options.server), place: options.place }] as const,
  );
  return { page, errors };
}
