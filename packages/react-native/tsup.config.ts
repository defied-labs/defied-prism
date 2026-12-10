import { defineConfig } from "tsup";

export default defineConfig({
  entry: { index: "src/index.ts" },
  format: ["esm"],
  dts: true,
  clean: true,
  // Peers and Prism packages stay imports: one React, one React Native, and
  // the app's own copies of core and tokens
  external: ["react", "react-native", "@defied/prism-core", "@defied/prism-tokens"],
});
