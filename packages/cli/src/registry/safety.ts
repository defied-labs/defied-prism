/**
 * Guards for what a registry controls: component names, template paths,
 * and any registry text or URL that ends up in a terminal message.
 */

/** A registry component name, as `registryDependencies` requires it. */
export const COMPONENT_NAME = /^[a-z][a-z0-9-]*$/;

// CSI (ESC [ or C1 0x9B) and OSC (ESC ] … BEL or ST) sequences, then any
// other two-byte ESC sequence
// biome-ignore lint/suspicious/noControlCharactersInRegex: matching control characters is the point
const ESCAPE_SEQUENCE = /(?:\u001b\[|\u009b)[0-?]*[ -/]*[@-~]|(?:\u001b\]|\u009d)[^\u0007\u001b\u009c]*(?:\u0007|\u001b\\|\u009c)?|\u001b[@-_]?/g;
// C0 (newlines and tabs included: one message line stays one line), DEL,
// C1 and the bidi overrides that reorder what a terminal shows
// biome-ignore lint/suspicious/noControlCharactersInRegex: matching control characters is the point
const CONTROL = /[\u0000-\u001f\u007f-\u009f\u202a-\u202e\u2066-\u2069]/g;

/**
 * Registry-controlled text made safe to print: escape sequences and control
 * characters removed (so it can't move the cursor, rewrite lines, set the
 * clipboard or fake a new line), truncated to `max` characters.
 */
export function sanitizeText(text: string, max = 200): string {
  const clean = String(text)
    .replace(ESCAPE_SEQUENCE, "")
    .replace(CONTROL, " ")
    .replace(/ {2,}/g, " ")
    .trim();
  return clean.length > max ? `${clean.slice(0, max)}…` : clean;
}

/**
 * A URL as it may appear in a message: no credentials, no query or fragment
 * (where tokens tend to live), no control characters.
 */
export function redactUrl(location: string): string {
  try {
    const url = new URL(location);
    const query = url.search || url.hash ? "?…" : "";
    return sanitizeText(
      `${url.protocol}//${url.host}${url.pathname}${query}`,
      300,
    );
  } catch {
    // Unparseable: drop anything that looks like userinfo and everything after ?/#
    return sanitizeText(
      location
        .replace(/^([^:/?#]+:)?\/\/[^/?#]*@/, "$1//")
        .replace(/[?#][\s\S]*$/, ""),
      300,
    );
  }
}

/** Throws unless `name` is a valid component name (it becomes part of paths and URLs). */
export function assertComponentName(
  name: unknown,
  origin = "Component",
): asserts name is string {
  if (typeof name !== "string" || !COMPONENT_NAME.test(name)) {
    throw new Error(
      `[prism] ${origin} ${JSON.stringify(sanitizeText(String(name), 60))} isn't a valid component name: use lowercase letters, digits and dashes, starting with a letter.`,
    );
  }
}

// One path segment: no `.`/`..`, no trailing dot or space (Windows drops
// them, so `.. ` would be `..`), no `:` (drive letters, NTFS streams)
const SOURCE_SEGMENT = /^[A-Za-z0-9_@+][A-Za-z0-9_@+.-]*$/;

/**
 * Throws unless a manifest's template `source` is a relative, forward-slash
 * path inside the component's directory.
 */
export function assertTemplateSource(
  source: unknown,
  component: string,
): asserts source is string {
  const ok =
    typeof source === "string" &&
    source.length <= 260 &&
    source
      .split("/")
      .every(
        (segment) => SOURCE_SEGMENT.test(segment) && !segment.endsWith("."),
      );
  if (!ok) {
    throw new Error(
      `[prism] Component "${component}": the template source ${JSON.stringify(sanitizeText(String(source), 80))} isn't a relative path inside the component's directory.`,
    );
  }
}

/**
 * A UNC path (`\\host\share`, `//host/share`, `\\?\UNC\…`, `\\.\UNC\…`):
 * reading it contacts the host over SMB or WebDAV. `\\?\C:\…` stays local.
 */
export function isNetworkPath(location: string): boolean {
  if (!/^[\\/]{2}/.test(location)) return false;
  return !/^[\\/]{2}[?.][\\/][A-Za-z]:/.test(location);
}

/** Throws for a network-share registry path unless `allowInsecure`. */
export function assertLocalRegistryPath(
  location: string,
  allowInsecure = false,
): void {
  if (!allowInsecure && isNetworkPath(location)) {
    throw new Error(
      `[prism] Refusing registry ${JSON.stringify(sanitizeText(location, 120))}: it's on a network share, and reading it connects to that host (over SMB or WebDAV, which can send your Windows credentials to it). Copy the registry to a local folder or use an https:// registry, or, if you trust the host, pass --allow-insecure-registry.`,
    );
  }
}
