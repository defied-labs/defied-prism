import { defineConfig } from "vitest/config";

/** Real-browser suites (Playwright + Chromium): `playwright install chromium` once. */
export default defineConfig({
  test: {
    include: ["test/**/*.test.ts"],
    testTimeout: 60_000,
    hookTimeout: 60_000,
  },
});
