// Single source for everything search engines and link unfurlers read:
// canonical origin, names, and the title wording per page type.

export const SITE_URL = "https://prism.defied.dev";
export const SITE_HOST = new URL(SITE_URL).host;
export const SITE_NAME = "Defied Prism";
export const GITHUB_URL = "https://github.com/defied-labs/defied-prism";
export const NPM_CLI_URL = "https://www.npmjs.com/package/@defied/prism-cli";

export const HOME_TITLE =
  "Defied Prism: Accessible React & Vue components, generated into your repo";
export const SITE_DESCRIPTION =
  "Accessible components generated for React or Vue, styled with Tailwind or CSS Modules, written into your repo as code you own.";

/**
 * Open Graph fields every page carries. A page's `openGraph` replaces the
 * layout's wholesale (Next.js doesn't deep-merge it), so pages spread this.
 */
export const BASE_OPEN_GRAPH = { siteName: SITE_NAME, locale: "en_US" } as const;

/** Brand primary (oklch(0.7318 0.1207 164.15)) in hex: OG image rendering has no oklch. */
export const BRAND_HEX = "#52c094";

export function isComponentPage(slug: readonly string[] | undefined): boolean {
  return slug?.[0] === "components" && slug.length === 2;
}

/**
 * Document title (before the "· Defied Prism" template) for a docs page.
 * Component pages carry the query people type ("alert component for vue"),
 * while the visible H1 stays the bare component name.
 */
export function docTitle(title: string, slug: readonly string[] | undefined): string {
  return isComponentPage(slug) ? `${title} component for React & Vue` : title;
}

export function absoluteUrl(path: string): string {
  return new URL(path, SITE_URL).toString();
}

/**
 * `version` changes the URL when the card's text changes, so social sites
 * (which cache images by URL) fetch the new card instead of the old one.
 */
export function docOgImagePath(slug: readonly string[] | undefined, version?: string): string {
  const path = ["/og/docs", ...(slug ?? []), "image.png"].join("/");
  return version ? `${path}?v=${version}` : path;
}

/** Short, stable FNV-1a hash of a card's text (no Node APIs, so it runs anywhere). */
export function contentVersion(...parts: (string | undefined)[]): string {
  let hash = 0x811c9dc5;
  for (const char of parts.join("\u0000")) {
    hash = Math.imul(hash ^ char.charCodeAt(0), 0x01000193);
  }
  return (hash >>> 0).toString(36);
}
