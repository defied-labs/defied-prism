/**
 * Bounded resolve cache (ADR V8). Equal inputs return the same
 * `ResolvedStyle` object, so 100 switches in one state share one style and a
 * toggle builds new objects only for the slots whose inputs changed.
 *
 * Object inputs (recipe, tokens, inherited text) are keyed by identity.
 * That's sound because the runtime never builds them per render: inherited
 * text is the parent's cached `ResolvedStyle.text`, tokens come from the
 * provider.
 */
import { resolveRecipe, type InheritedText, type NativeRecipe, type ResolvedStyle } from "@defied/prism-core/styles";
import type { NativeTokens } from "@defied/prism-tokens";

export interface ResolveRequest {
  recipe: NativeRecipe;
  slot: string;
  part?: string;
  variants: Readonly<Record<string, string | boolean | undefined>>;
  root: ReadonlySet<string>;
  self?: ReadonlySet<string>;
  tokens: NativeTokens;
  theme: string;
  inherited: InheritedText;
  reducedMotion: boolean;
}

export interface ResolveCache {
  resolve(request: ResolveRequest): ResolvedStyle;
  readonly stats: Readonly<{ hits: number; misses: number; size: number }>;
}

const sorted = (states: ReadonlySet<string> | undefined) => (states ? [...states].sort() : []);

function variantKey(variants: ResolveRequest["variants"]): [string, string][] {
  return Object.keys(variants)
    .filter((k) => variants[k] !== undefined)
    .sort()
    // JSON, not String: false (no value) and "false" (the value named false) resolve differently
    .map((k) => [k, JSON.stringify(variants[k])]);
}

/** @param limit entries kept before the least recently used is evicted */
export function createResolveCache(limit = 1000): ResolveCache {
  if (!Number.isInteger(limit) || limit < 1) throw new Error(`[prism] Cache limit must be a positive integer, got ${limit}.`);
  const ids = new WeakMap<object, number>();
  let nextId = 0;
  const id = (o: object) => {
    let n = ids.get(o);
    if (n === undefined) {
      n = nextId++;
      ids.set(o, n);
    }
    return n;
  };
  // Map iteration order is insertion order: re-inserting on a hit makes it LRU
  const entries = new Map<string, ResolvedStyle>();
  // Equal text shares one object, so a parent that re-resolves to the same
  // text doesn't turn every descendant's lookup into a miss
  const texts = new Map<string, InheritedText>();
  const intern = (text: InheritedText) => {
    const key = JSON.stringify(text);
    const known = texts.get(key);
    if (known) return known;
    if (texts.size >= limit) texts.clear();
    texts.set(key, text);
    return text;
  };
  let hits = 0;
  let misses = 0;

  return {
    resolve(r) {
      // JSON, not a joined string: no value can forge a separator
      const key = JSON.stringify([
        id(r.recipe),
        r.slot,
        r.part ?? "",
        variantKey(r.variants),
        sorted(r.root),
        sorted(r.self),
        id(r.tokens),
        r.theme,
        r.reducedMotion ? 1 : 0,
        id(r.inherited),
      ]);
      const hit = entries.get(key);
      if (hit) {
        hits++;
        entries.delete(key);
        entries.set(key, hit);
        return hit;
      }
      misses++;
      const fresh = resolveRecipe(r.recipe, r.part ? { slot: r.slot, part: r.part } : { slot: r.slot }, {
        variants: r.variants,
        root: r.root,
        self: r.self,
        tokens: r.tokens,
        theme: r.theme,
        inherited: r.inherited,
        reducedMotion: r.reducedMotion,
      });
      const text = intern(fresh.text);
      const resolved = text === fresh.text ? fresh : { ...fresh, text };
      entries.set(key, resolved);
      if (entries.size > limit) entries.delete(entries.keys().next().value!);
      return resolved;
    },
    get stats() {
      return { hits, misses, size: entries.size };
    },
  };
}
