export type WebFramework = "react" | "vue";
export type Styling = "tailwind" | "css-modules" | "css";

/**
 * What a component's styles compile to: a web styling engine, or the native
 * recipe that React Native resolves at runtime (ADR-0001 §6).
 */
export type StyleTarget = Styling | "native";

interface BaseConfig {
  componentsPath: string;
  registryPath?: string;
  components?: string[];
}

export interface WebConfig extends BaseConfig {
  framework: WebFramework;
  styling: Styling;
}

/** React Native has no styling choice: components carry their recipe. */
export interface NativeConfig extends BaseConfig {
  framework: "react-native";
  styling?: undefined;
}

export type PrismConfig = WebConfig | NativeConfig;

export const FRAMEWORKS = ["react", "vue", "react-native"] as const satisfies readonly PrismConfig["framework"][];
export const STYLINGS = ["tailwind", "css-modules", "css"] as const satisfies readonly Styling[];
