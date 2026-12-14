import { redactUrl, sanitizeText } from "./safety";

export class RegistryClientError extends Error {
  constructor(
    message: string,
    public readonly code: string,
    public readonly statusCode?: number,
  ) {
    super(message);
    this.name = "RegistryClientError";
  }
}

/**
 * Hosts a plain-http registry may use without opting in: traffic to them
 * never leaves the machine. Matched on the WHATWG-normalized hostname, so
 * `127.1` or `0x7f.0.0.1` count, while `localhost.evil.com`, `127.0.0.1.nip.io`
 * and `[::ffff:127.0.0.1]` don't.
 */
function isLoopback(hostname: string): boolean {
  return (
    hostname === "localhost" ||
    hostname === "[::1]" ||
    /^127(\.\d{1,3}){3}$/.test(hostname)
  );
}

/**
 * Parses a registry URL and applies the transport policy: http(s) only,
 * and plain http only to a loopback host unless `allowInsecure`. Templates
 * fetched from a registry are written into the project as code, and plain
 * http lets anyone on the network rewrite them.
 */
export function parseRegistryUrl(location: string, allowInsecure = false): URL {
  let url: URL;
  try {
    url = new URL(location);
  } catch {
    throw new RegistryClientError(
      `[prism] Registry "${redactUrl(location)}" isn't a valid URL.`,
      "INVALID_URL",
    );
  }
  // Credentials stay out of every message
  const shown = redactUrl(url.href);
  if (url.protocol !== "https:" && url.protocol !== "http:") {
    throw new RegistryClientError(
      `[prism] Registry "${url.protocol}…": only http:// and https:// registries are supported (or a local path).`,
      "UNSUPPORTED_SCHEME",
    );
  }
  if (url.username || url.password) {
    // Never printed: they'd end up in logs and in every fetch error
    throw new RegistryClientError(
      `[prism] Refusing registry ${shown}: its URL carries credentials, which would be printed and logged with it. Remove them from the URL.`,
      "CREDENTIALS_IN_URL",
    );
  }
  if (url.protocol === "http:" && !allowInsecure && !isLoopback(url.hostname)) {
    throw new RegistryClientError(
      `[prism] Refusing registry ${shown}: plain http:// isn't encrypted, so anyone on the network could change the component code written into your project. Use https://, or, if you trust the network, pass --allow-insecure-registry.`,
      "INSECURE_REGISTRY",
    );
  }
  return url;
}

/** Redirect hops followed before giving up. */
export const MAX_REDIRECTS = 5;
/** Largest registry response read, in bytes. */
export const MAX_BODY_BYTES = 5 * 1024 * 1024;
/** How much of an error response is read to show in the message. */
const ERROR_BODY_BYTES = 4096;

export interface FetchPolicy {
  /** The registry's base URL: the origin a plain-http redirect may stay on. */
  base: URL;
  allowInsecure: boolean;
  /** Sent only to the base URL's origin. */
  token?: string;
  /** For the whole request: redirects, headers and body. */
  timeout: number;
}

/**
 * Where a redirect from `current` may go: wherever `parseRegistryUrl`
 * allows, and over plain http only within the registry's own origin.
 */
function redirectTarget(
  location: string | null,
  current: URL,
  policy: FetchPolicy,
): URL {
  if (!location) {
    throw new RegistryClientError(
      `[prism] ${redactUrl(current.href)} answered with a redirect without a Location.`,
      "REDIRECT_REFUSED",
    );
  }
  let next: URL;
  try {
    next = parseRegistryUrl(
      new URL(location, current).href,
      policy.allowInsecure,
    );
  } catch (error) {
    const reason =
      error instanceof Error
        ? error.message.replace(/^\[prism\] /, "")
        : String(error);
    throw new RegistryClientError(
      `[prism] Refusing the redirect from ${redactUrl(current.href)}: ${reason}`,
      "REDIRECT_REFUSED",
    );
  }
  if (next.protocol !== "https:" && next.origin !== policy.base.origin) {
    throw new RegistryClientError(
      `[prism] Refusing the redirect from ${redactUrl(current.href)} to ${redactUrl(next.href)}: a registry may redirect to another host over https:// only.`,
      "REDIRECT_REFUSED",
    );
  }
  return next;
}

/**
 * Reads at most `limit` bytes of `response`'s body. Past it, throws, or with
 * `truncate` returns what was read.
 */
async function readBody(
  response: Response,
  url: URL,
  limit: number,
  truncate = false,
): Promise<string> {
  const declared = Number(response.headers.get("content-length"));
  const tooLarge = () =>
    new RegistryClientError(
      `[prism] ${redactUrl(url.href)} is larger than ${limit / (1024 * 1024)} MB; a registry file shouldn't be.`,
      "RESPONSE_TOO_LARGE",
    );
  if (!truncate && declared > limit) {
    await response.body?.cancel().catch(() => {});
    throw tooLarge();
  }
  if (!response.body) return "";
  const reader = response.body.getReader();
  const chunks: Uint8Array[] = [];
  let size = 0;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    chunks.push(value);
    size += value.byteLength;
    if (size > limit) {
      await reader.cancel().catch(() => {});
      if (!truncate) throw tooLarge();
      break;
    }
  }
  return new TextDecoder().decode(Buffer.concat(chunks).subarray(0, limit));
}

async function send(
  url: URL,
  policy: FetchPolicy,
  signal: AbortSignal,
): Promise<Response> {
  const sameOrigin = url.origin === policy.base.origin;
  try {
    return await fetch(url.href, {
      redirect: "manual",
      signal,
      headers: {
        "Content-Type": "application/json",
        ...(policy.token &&
          sameOrigin && { Authorization: `Bearer ${policy.token}` }),
      },
    });
  } catch (error) {
    if (signal.aborted) throw error;
    const cause = (error as { cause?: { code?: string; message?: string } })
      ?.cause;
    const detail = sanitizeText(
      cause?.code ??
        cause?.message ??
        (error as Error)?.message ??
        String(error),
    );
    throw new RegistryClientError(
      `Failed to fetch ${redactUrl(url.href)}: ${detail}`,
      "FETCH_FAILED",
    );
  }
}

async function fetchFollowing(
  url: URL,
  policy: FetchPolicy,
  signal: AbortSignal,
): Promise<string> {
  let current = url;
  for (let hop = 0; ; hop++) {
    const response = await send(current, policy, signal);
    if (response.status >= 300 && response.status < 400) {
      await response.body?.cancel().catch(() => {});
      if (hop === MAX_REDIRECTS) {
        throw new RegistryClientError(
          `[prism] Fetching ${redactUrl(url.href)} took more than ${MAX_REDIRECTS} redirects.`,
          "TOO_MANY_REDIRECTS",
        );
      }
      current = redirectTarget(
        response.headers.get("location"),
        current,
        policy,
      );
      continue;
    }
    if (!response.ok) {
      const body = await readBody(
        response,
        current,
        ERROR_BODY_BYTES,
        true,
      ).catch(() => "");
      throw new RegistryClientError(
        `Failed to fetch ${redactUrl(current.href)}: ${response.status} ${sanitizeText(response.statusText, 80)} ${sanitizeText(body)}`.trimEnd(),
        "FETCH_FAILED",
        response.status,
      );
    }
    return readBody(response, current, MAX_BODY_BYTES);
  }
}

/**
 * GETs a registry file as text: redirects checked hop by hop against the URL
 * policy, the body capped at `MAX_BODY_BYTES`, and one timeout for all of it.
 */
export async function fetchRegistryText(
  url: string,
  policy: FetchPolicy,
): Promise<string> {
  const target = new URL(url);
  const signal = AbortSignal.timeout(policy.timeout);
  try {
    return await fetchFollowing(target, policy, signal);
  } catch (error) {
    if (signal.aborted && !(error instanceof RegistryClientError)) {
      throw new RegistryClientError(
        `[prism] Fetching ${redactUrl(target.href)} timed out after ${policy.timeout}ms.`,
        "TIMEOUT",
      );
    }
    throw error;
  }
}
