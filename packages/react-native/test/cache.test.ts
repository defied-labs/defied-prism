import { describe, expect, it } from "vitest";
import { buildTokensNative } from "@defied/prism-tokens";

import { createResolveCache, type ResolveRequest } from "../src/cache";
import { switchNative, tokens } from "./fixtures";

const text = () => ({
  fontSize: 16,
  lineHeight: 1.5,
  color: "#09090bff",
  fontFamily: null,
  fontWeight: "400",
  letterSpacing: 0,
});

const request = (over: Partial<ResolveRequest> = {}): ResolveRequest => ({
  recipe: switchNative,
  slot: "track",
  variants: { size: "md" },
  root: new Set(),
  tokens,
  theme: "light",
  inherited: text(),
  reducedMotion: false,
  ...over,
});

describe("resolve cache (V8)", () => {
  it("returns the same object for equal inputs, so equal instances share styles", () => {
    const cache = createResolveCache();
    const inherited = text();
    const a = cache.resolve(request({ inherited, root: new Set(["checked", "hover"]) }));
    const b = cache.resolve(request({ inherited, root: new Set(["hover", "checked"]), variants: { size: "md" } }));
    expect(b).toBe(a);
    expect(cache.stats).toEqual({ hits: 1, misses: 1, size: 1 });
  });

  it("misses on every input that changes the result", () => {
    const cache = createResolveCache();
    const inherited = text();
    const base = cache.resolve(request({ inherited }));
    for (const over of [
      { root: new Set(["checked"]) },
      { variants: { size: "sm" } },
      { theme: "dark" },
      { reducedMotion: true },
      { slot: "thumb" },
      { tokens: buildTokensNative() },
    ] satisfies Partial<ResolveRequest>[]) {
      expect(cache.resolve(request({ inherited, ...over }))).not.toBe(base);
    }
    expect(cache.stats.hits).toBe(0);
  });

  it("keeps false (no value) and the string \"false\" apart", () => {
    const cache = createResolveCache();
    const inherited = text();
    cache.resolve(request({ inherited, variants: { size: false } }));
    // "false" names a size the recipe doesn't have: it must resolve, and throw, not hit false's entry
    expect(() => cache.resolve(request({ inherited, variants: { size: "false" } }))).toThrow(/size/);
    expect(cache.stats).toMatchObject({ hits: 0, misses: 2 });
  });

  it("keys on the inherited text, so a child under a differently coloured parent re-resolves", () => {
    const cache = createResolveCache();
    const a = cache.resolve(request({ slot: "track", inherited: text() }));
    const b = cache.resolve(request({ slot: "track", inherited: { ...text(), color: "#ff0000ff" } }));
    expect(b).not.toBe(a);
    expect(b.text.color).toBe("#ff0000ff");
  });

  it("keys on part and self states too", () => {
    const cache = createResolveCache();
    const inherited = text();
    const a = cache.resolve(request({ inherited, slot: "thumb" }));
    expect(cache.resolve(request({ inherited, slot: "thumb", self: new Set(["hover"]) }))).not.toBe(a);
  });

  it("can't be forged by values that contain separators", () => {
    const cache = createResolveCache();
    const inherited = text();
    cache.resolve(request({ inherited, slot: "thumb" }));
    // A forged slot name used to collide with a joined key; now it reaches the resolver, which finds no rules
    const forged = cache.resolve(request({ inherited, slot: 'thumb","' }));
    expect(cache.stats.misses).toBe(2);
    expect(forged.box).toEqual({});
  });

  it("treats an undefined variant as the default, not as a new key", () => {
    const cache = createResolveCache();
    const inherited = text();
    const a = cache.resolve(request({ inherited, variants: {} }));
    expect(cache.resolve(request({ inherited, variants: { size: undefined } }))).toBe(a);
  });

  it("interns equal text, so a parent that re-resolves doesn't make descendants miss", () => {
    const cache = createResolveCache();
    const a = cache.resolve(request({ slot: "root", inherited: text(), root: new Set() }));
    const b = cache.resolve(request({ slot: "root", inherited: a.text, root: new Set(["hover"]) }));
    expect(b).not.toBe(a);
    expect(b.text).toBe(a.text);
  });

  it("evicts the least recently used entry past its limit", () => {
    const cache = createResolveCache(2);
    const inherited = text();
    const first = cache.resolve(request({ inherited }));
    cache.resolve(request({ inherited, slot: "thumb" }));
    cache.resolve(request({ inherited })); // touch first
    cache.resolve(request({ inherited, slot: "root" })); // evicts thumb
    expect(cache.stats.size).toBe(2);
    expect(cache.resolve(request({ inherited }))).toBe(first);
    expect(cache.stats.misses).toBe(3);
  });

  it("rejects a limit that can't bound anything", () => {
    expect(() => createResolveCache(0)).toThrow(/positive integer/);
  });
});
