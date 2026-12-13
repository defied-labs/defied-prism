import { createContext, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { AccessibilityInfo, Platform } from "react-native";
import type { InheritedText } from "@defied/prism-core/styles";
import { buildTokensNative, type NativeTokens } from "@defied/prism-tokens";

import { createResolveCache, type ResolveCache } from "./cache";
import { capabilitiesFor, reportOnce, warnReducedEffect, type Capabilities, type ReducedEffectReporter } from "./capabilities";
import { TextContext, TextMotionContext } from "./text";
import { LayoutContext } from "./layout";

export interface PrismEnv {
  tokens: NativeTokens;
  theme: string;
  reducedMotion: boolean;
  /** false: no transition driver runs; styles snap (motion is optional, D4) */
  animate: boolean;
  platform: string;
  capabilities: Capabilities;
  cache: ResolveCache;
  report: ReducedEffectReporter;
}

const EnvContext = createContext<PrismEnv | null>(null);

let defaultTokens: NativeTokens | undefined;
/** Built once, on first use, so importing the runtime costs nothing. */
function prismTokens(): NativeTokens {
  defaultTokens ??= buildTokensNative();
  return defaultTokens;
}

export function useOsReducedMotion(): boolean {
  const [reduced, setReduced] = useState(false);
  useEffect(() => {
    let live = true;
    AccessibilityInfo.isReduceMotionEnabled().then(
      (value) => live && setReduced(value),
      // No reading on this platform: keep motion, which is what CSS does
      // without prefers-reduced-motion support
      () => undefined,
    );
    // RN returns a subscription; react-native-web returns nothing
    const sub = AccessibilityInfo.addEventListener("reduceMotionChanged", setReduced) as { remove(): void } | undefined;
    return () => {
      live = false;
      sub?.remove();
    };
  }, []);
  return reduced;
}

export interface PrismProviderProps {
  theme: string;
  /** Keep it stable (module scope or memo): a new object per render makes every slot re-resolve */
  tokens?: NativeTokens;
  animate?: boolean;
  /** Overrides the OS setting (tests, previews) */
  reducedMotion?: boolean;
  /** Overrides measured capabilities, such as for a platform not yet measured */
  capabilities?: Partial<Capabilities>;
  /** Receives each dropped effect once per recipe, slot and property; warns by default */
  onReducedEffect?: ReducedEffectReporter;
  /** Shares a cache across providers, or exposes its stats */
  cache?: ResolveCache;
  children: ReactNode;
}

export function PrismProvider(props: PrismProviderProps) {
  const osReduced = useOsReducedMotion();
  const tokens = props.tokens ?? prismTokens();
  if (!Object.hasOwn(tokens.themes, props.theme)) {
    throw new Error(`[prism] Unknown theme ${JSON.stringify(props.theme)}; tokens have ${Object.keys(tokens.themes).join(", ")}.`);
  }
  const [ownCache] = useState(createResolveCache);
  // One stable, deduplicating reporter that always calls the latest callback
  const onReducedEffect = useRef(props.onReducedEffect);
  useEffect(() => {
    onReducedEffect.current = props.onReducedEffect;
  });
  const [report] = useState(() => {
    const warn = warnReducedEffect();
    return reportOnce((effect) => (onReducedEffect.current ?? warn)(effect));
  });
  const capabilityKey = JSON.stringify(props.capabilities ?? {});
  const env = useMemo<PrismEnv>(
    () => ({
      tokens,
      theme: props.theme,
      reducedMotion: props.reducedMotion ?? osReduced,
      animate: props.animate ?? true,
      platform: Platform.OS,
      capabilities: capabilitiesFor(Platform.OS, JSON.parse(capabilityKey) as Partial<Capabilities>),
      cache: props.cache ?? ownCache,
      report,
    }),
    [tokens, props.theme, props.reducedMotion, osReduced, props.animate, capabilityKey, props.cache, ownCache, report],
  );
  const rootText = useMemo<InheritedText>(
    () => ({
      fontSize: tokens.text.md,
      lineHeight: tokens.leading.normal,
      color: tokens.themes[props.theme as keyof NativeTokens["themes"]].fg,
      fontFamily: tokens.font.sans,
      fontWeight: tokens.weight.regular,
      letterSpacing: 0,
    }),
    [tokens, props.theme],
  );
  return (
    <EnvContext.Provider value={env}>
      <LayoutContext.Provider value="block">
        <TextContext.Provider value={rootText}>
          {/* A nested provider starts fresh: its theme and animate setting, not an outer slot's text motion */}
          <TextMotionContext.Provider value={null}>{props.children}</TextMotionContext.Provider>
        </TextContext.Provider>
      </LayoutContext.Provider>
    </EnvContext.Provider>
  );
}

export function useEnv(): PrismEnv {
  const env = useContext(EnvContext);
  if (!env) throw new Error("[prism] Prism components need a <PrismProvider> above them.");
  return env;
}
