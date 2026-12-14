import fs from "node:fs/promises";
import path from "node:path";
import type { ComponentManifest } from "./ComponentManifest";
import { ManifestValidator } from "./ManifestValidator";
import { RecipeValidator } from "./RecipeValidator";
import {
  assertComponentName,
  assertLocalRegistryPath,
  assertTemplateSource,
  redactUrl,
  sanitizeText,
} from "./safety";
import { fetchRegistryText, parseRegistryUrl, RegistryClientError } from "./transport";

export { parseRegistryUrl, RegistryClientError } from "./transport";
import type { Recipe } from "@defied/prism-style-engine";

export type RegistryClient = RegistryClientInterface;

export interface RegistryClientInterface {
  getManifest(component: string): Promise<ComponentManifest>;
  getRecipe(component: string): Promise<Recipe>;
  getFile(component: string, file: string): Promise<string>;
}

export class LocalRegistryClient implements RegistryClientInterface {
  private registryPath: string;

  /** Refuses a network-share path (UNC) unless `allowInsecure`: see `assertLocalRegistryPath`. */
  constructor(regPath: string, allowInsecure = false) {
    assertLocalRegistryPath(regPath, allowInsecure);
    this.registryPath = path.resolve(regPath);
  }

  private componentDir(component: string): string {
    assertComponentName(component);
    return path.join(this.registryPath, "components", component);
  }

  async getManifest(component: string): Promise<ComponentManifest> {
    const file = path.join(this.componentDir(component), "manifest.json");

    let content: string;
    try {
      content = await fs.readFile(file, "utf8");
    } catch {
      throw new Error(`[prism] Component "${component}" not found in registry at path "${file}".`);
    }

    let data: unknown;
    try {
      data = JSON.parse(content);
    } catch (err: any) {
      throw new Error(
        `[prism] Failed to parse manifest JSON for component "${component}": ${sanitizeText(err?.message ?? String(err))}`,
      );
    }

    return ManifestValidator.validate(data, component);
  }

  async getRecipe(component: string): Promise<Recipe> {
    const file = path.join(this.componentDir(component), "recipe.json");

    let content: string;
    try {
      content = await fs.readFile(file, "utf8");
    } catch {
      throw new Error(`[prism] Recipe recipe.json not found for component "${component}" at path "${file}".`);
    }

    return RecipeValidator.parse(content, component);
  }

  async getFile(component: string, file: string) {
    const dir = this.componentDir(component);
    assertTemplateSource(file, component);
    const target = path.resolve(dir, file);
    // Belt and braces: whatever the segment check missed, stay in the directory
    const relative = path.relative(dir, target);
    if (relative === "" || relative.startsWith("..") || path.isAbsolute(relative)) {
      throw new Error(`[prism] Component "${component}": the template source "${file}" leaves the component's directory.`);
    }

    try {
      return await fs.readFile(target, "utf8");
    } catch {
      throw new Error(`[prism] File "${file}" for component "${component}" not found at path "${target}".`);
    }
  }
}

/** `scheme:` of two or more characters: a URL, not a path (`C:\…` has one). */
const URL_LIKE = /^[a-z][a-z0-9+.-]+:/i;

/** Whether `location` names a URL (any scheme) rather than a local path. */
export function isRegistryUrl(location: string): boolean {
  return URL_LIKE.test(location);
}

export interface RemoteRegistryOptions {
  baseUrl: string;
  /** Allow plain http:// to a non-loopback host (--allow-insecure-registry). */
  allowInsecure?: boolean;
  token?: string;
  timeout?: number;
  cache?: Map<string, { data: any; expires: number }>;
}

export class RemoteRegistryClient implements RegistryClientInterface {
  private baseUrl: string;
  private base: URL;
  private allowInsecure: boolean;
  private token?: string;
  private timeout: number;
  private cache: Map<string, { data: any; expires: number }>;

  constructor(options: RemoteRegistryOptions) {
    this.allowInsecure = options.allowInsecure === true;
    this.base = parseRegistryUrl(options.baseUrl, this.allowInsecure);
    this.baseUrl = options.baseUrl.replace(/\/$/, "");
    this.token = options.token;
    this.timeout = options.timeout ?? 30000;
    this.cache = options.cache ?? new Map();
  }

  private getCacheKey(endpoint: string): string {
    return `${this.baseUrl}${endpoint}`;
  }

  private getCached<T>(key: string): T | null {
    const entry = this.cache.get(key);
    if (!entry) return null;
    if (Date.now() > entry.expires) {
      this.cache.delete(key);
      return null;
    }
    return entry.data as T;
  }

  private setCache(key: string, data: any, ttlMs = 60000): void {
    this.cache.set(key, { data, expires: Date.now() + ttlMs });
  }

  private fetchText(url: string): Promise<string> {
    return fetchRegistryText(url, {
      base: this.base,
      allowInsecure: this.allowInsecure,
      token: this.token,
      timeout: this.timeout,
    });
  }

  private async fetchJson<T>(url: string): Promise<T> {
    const text = await this.fetchText(url);
    try {
      return JSON.parse(text) as T;
    } catch {
      throw new RegistryClientError(`[prism] ${redactUrl(url)} isn't valid JSON.`, "INVALID_JSON");
    }
  }

  async getManifest(component: string): Promise<ComponentManifest> {
    assertComponentName(component);
    const cacheKey = this.getCacheKey(`/components/${component}/manifest.json`);
    const cached = this.getCached<ComponentManifest>(cacheKey);
    if (cached) return cached;

    const url = `${this.baseUrl}/components/${component}/manifest.json`;
    const data = await this.fetchJson<any>(url);
    const manifest = ManifestValidator.validate(data, component);
    this.setCache(cacheKey, manifest);
    return manifest;
  }

  async getRecipe(component: string): Promise<Recipe> {
    assertComponentName(component);
    const cacheKey = this.getCacheKey(`/components/${component}/recipe.json`);
    const cached = this.getCached<Recipe>(cacheKey);
    if (cached) return cached;

    const url = `${this.baseUrl}/components/${component}/recipe.json`;
    const recipe = RecipeValidator.validate(await this.fetchJson<unknown>(url), component);
    this.setCache(cacheKey, recipe);
    return recipe;
  }

  async getFile(component: string, file: string) {
    assertComponentName(component);
    assertTemplateSource(file, component);
    const cacheKey = this.getCacheKey(`/components/${component}/${file}`);
    const cached = this.getCached<string>(cacheKey);
    if (cached) return cached;

    const url = `${this.baseUrl}/components/${component}/${file}`;
    const text = await this.fetchText(url);
    this.setCache(cacheKey, text);
    return text;
  }

  clearCache(): void {
    this.cache.clear();
  }

  setToken(token: string | undefined): void {
    this.token = token;
    this.clearCache(); // Clear cache when auth changes
  }
}

/**
 * A client for a registry path or URL. Anything with a `scheme:` is a URL
 * and must pass `parseRegistryUrl` (so `HTTP://…` or `file:…` never fall
 * through to the filesystem client); everything else is a local path, and
 * a network-share (UNC) path is refused unless `allowInsecure`.
 */
export function createRegistryClient(
  registryPath: string,
  options: Omit<RemoteRegistryOptions, "baseUrl"> = {},
): RegistryClientInterface {
  if (isRegistryUrl(registryPath)) {
    return new RemoteRegistryClient({ ...options, baseUrl: registryPath });
  }
  return new LocalRegistryClient(registryPath, options.allowInsecure);
}
