import { fileURLToPath } from "node:url";
import { defineConfig } from "vitest/config";

// Integration tests render through react-native-web: same components, same
// Animated and Pressable contracts, running in jsdom. Device behaviour
// (Windows focus rect, shadow rendering) is checked on devices, not here.
export default defineConfig({
  resolve: {
    alias: [
      { find: /^react-native$/, replacement: "react-native-web" },
      // Templates import the runtime by name, as an app does
      { find: /^@defied\/prism-react-native$/, replacement: fileURLToPath(new URL("./src/index.ts", import.meta.url)) },
    ],
  },
  test: {
    environment: "jsdom",
    // react-native-web swaps in AnimatedMock (every animation ends at once)
    // when NODE_ENV is "test"; the driver must run on the real Animated
    env: { NODE_ENV: "development" },
    include: ["test/**/*.test.{ts,tsx}"],
  },
});
