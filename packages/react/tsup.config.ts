import { defineConfig } from "tsup";

export default defineConfig({
  entry: { index: "src/index.ts", native: "src/native.ts" },
  format: ["esm"],
  dts: true,
  clean: true,
  external: ["react", "@defied/prism-core"],
  // Every export is a hook or a hook-using component: mark the module as a
  // client boundary so Next.js (RSC) accepts imports from server files.
  banner: { js: '"use client";' },
});
