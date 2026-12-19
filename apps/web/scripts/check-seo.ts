// Post-build SEO check: reads what `next build` prerendered (.next/server/app)
// and fails if a crawler or link unfurler would get broken metadata.
// The expected page list comes from content/docs on disk, independently of
// the fumadocs loader the site itself uses. Run after `pnpm build`.

import { existsSync, readdirSync, readFileSync } from "node:fs";
import { dirname, join, relative, resolve } from "node:path";
import { fileURLToPath } from "node:url";

import { SITE_URL } from "../src/lib/site";

const appDir = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const out = join(appDir, ".next/server/app");
const contentDir = join(appDir, "content/docs");
const errors: string[] = [];
const fail = (msg: string) => errors.push(msg);

function read(file: string): string | undefined {
  const path = join(out, file);
  return existsSync(path) ? readFileSync(path, "utf8") : undefined;
}

/** "/docs/components/alert" for content/docs/components/alert.mdx */
function expectedDocPaths(): string[] {
  const walk = (dir: string): string[] =>
    readdirSync(dir, { withFileTypes: true }).flatMap((entry) =>
      entry.isDirectory() ? walk(join(dir, entry.name)) : [join(dir, entry.name)],
    );
  return walk(contentDir)
    .filter((file) => file.endsWith(".mdx"))
    .map((file) => relative(contentDir, file).replace(/\\/g, "/").replace(/\.mdx$/, ""))
    .map((slug) => (slug === "index" ? "/docs" : `/docs/${slug.replace(/\/index$/, "")}`));
}

function attrs(html: string, tag: string, match: RegExp): string[] {
  const found = html.match(new RegExp(`<${tag}\\b[^>]*>`, "g")) ?? [];
  return found.filter((t) => match.test(t));
}

function attr(tagHtml: string, name: string): string | undefined {
  return tagHtml.match(new RegExp(`${name}="([^"]*)"`))?.[1];
}

const metaContent = (html: string, property: string) =>
  attrs(html, "meta", new RegExp(`(property|name)="${property}"`)).map((t) => attr(t, "content"));

/** Prerendered file for a same-origin image URL, ignoring its ?v= cache buster. */
function imageFile(url: string): string {
  const path = new URL(url).pathname.replace(/^\//, "");
  return path === "opengraph-image" ? "opengraph-image.body" : `${path}.body`;
}

function checkPage(path: string) {
  const file = path === "/" ? "index.html" : `${path.slice(1)}.html`;
  const html = read(file);
  if (!html) return fail(`${path}: not prerendered (${file} missing)`);
  const url = new URL(path, SITE_URL).toString().replace(/\/$/, "");

  const canonicals = attrs(html, "link", /rel="canonical"/).map((t) => attr(t, "href"));
  if (canonicals.length !== 1 || canonicals[0]?.replace(/\/$/, "") !== url)
    fail(`${path}: canonical should be ${url}, got ${JSON.stringify(canonicals)}`);

  const titles = html.match(/<title>[^<]*<\/title>/g) ?? [];
  if (titles.length !== 1) fail(`${path}: expected one <title>, got ${titles.length}`);
  if (metaContent(html, "description").length !== 1) fail(`${path}: expected one meta description`);

  for (const property of ["og:title", "og:description", "og:url", "og:site_name", "og:locale", "twitter:card"]) {
    if (metaContent(html, property).length !== 1) fail(`${path}: expected one ${property}`);
  }

  const images = metaContent(html, "og:image");
  if (images.length !== 1 || !images[0]) fail(`${path}: expected one og:image, got ${images.length}`);
  else if (!images[0].startsWith(SITE_URL)) fail(`${path}: og:image ${images[0]} isn't on ${SITE_URL}`);
  else if (!read(imageFile(images[0]))) fail(`${path}: og:image ${images[0]} has no prerendered image`);

  const jsonLd = html.match(/<script type="application\/ld\+json">([^<]*)<\/script>/g) ?? [];
  if (jsonLd.length === 0) fail(`${path}: no JSON-LD`);
  for (const block of jsonLd) {
    try {
      JSON.parse(block.replace(/^<script[^>]*>/, "").replace(/<\/script>$/, ""));
    } catch {
      fail(`${path}: JSON-LD doesn't parse`);
    }
  }
}

function checkNotFound() {
  const html = read("_not-found.html");
  if (!html) return fail("_not-found.html missing");
  if (attrs(html, "link", /rel="canonical"/).length > 0)
    fail("404 page has a canonical: a page-specific canonical is leaking from a layout");
}

function checkSitemap(paths: string[]) {
  const xml = read("sitemap.xml.body");
  if (!xml) return fail("sitemap.xml not prerendered");
  const locs = [...xml.matchAll(/<loc>([^<]+)<\/loc>/g)].map((m) => m[1].replace(/\/$/, ""));
  const expected = paths.map((p) => new URL(p, SITE_URL).toString().replace(/\/$/, ""));
  for (const url of expected) if (!locs.includes(url)) fail(`sitemap.xml is missing ${url}`);
  for (const url of locs) if (!expected.includes(url)) fail(`sitemap.xml lists ${url}, which isn't a page`);
}

function checkRobots() {
  const robots = read("robots.txt.body");
  if (!robots) return fail("robots.txt not prerendered");
  if (!robots.includes(`Sitemap: ${SITE_URL}/sitemap.xml`)) fail("robots.txt doesn't point at the sitemap");
  if (/^Disallow:\s*\/\s*$/m.test(robots)) fail("robots.txt disallows the whole site");
}

function checkLlms(docPaths: string[]) {
  const index = read("llms.txt.body");
  const full = read("llms-full.txt.body");
  if (!index || !full) return fail("llms.txt or llms-full.txt not prerendered");
  for (const path of docPaths) {
    if (!index.includes(`(${new URL(path, SITE_URL)})`)) fail(`llms.txt doesn't link ${path}`);
  }
  if (/<(Demo|ApiReference)\s/.test(full)) fail("llms-full.txt has unexpanded <Demo> or <ApiReference>");
  for (const file of ["llms.txt.meta", "llms-full.txt.meta"]) {
    const meta = JSON.parse(read(file) ?? "{}") as { headers?: Record<string, string> };
    if (meta.headers?.["x-robots-tag"] !== "noindex") fail(`${file}: missing X-Robots-Tag: noindex`);
  }
}

if (!existsSync(out)) {
  console.error("check-seo: no .next build output; run `pnpm build` first");
  process.exit(1);
}

const docPaths = expectedDocPaths();
for (const path of ["/", ...docPaths]) checkPage(path);
checkNotFound();
checkSitemap(["/", ...docPaths]);
checkRobots();
checkLlms(docPaths);

if (errors.length) {
  console.error(`check-seo: ${errors.length} problem(s)\n${errors.map((e) => `  - ${e}`).join("\n")}`);
  process.exit(1);
}
console.log(`check-seo: ${docPaths.length + 1} pages, sitemap, robots, llms and 404 OK`);
