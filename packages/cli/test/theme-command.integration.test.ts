import fs from "node:fs/promises";
import os from "node:os";
import path from "node:path";

import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { themeCommand } from "../src/commands/theme";

/** Declarations inside the first block whose selector starts with `selector`. */
function section(css: string, selector: string): Record<string, string> {
  const start = css.indexOf(`${selector}`);
  if (start < 0) throw new Error(`no ${selector} block`);
  const body = css.slice(css.indexOf("{", start) + 1, css.indexOf("}", start));
  return Object.fromEntries([...body.matchAll(/--prism-color-([\w-]+):\s*([^;]+);/g)].map((m) => [m[1], m[2]]));
}

const FAMILY = ["primary", "primary-fg", "primary-hover", "primary-active", "primary-subtle", "primary-subtle-fg", "primary-border", "ring", "link", "link-hover"];

describe("prism theme writes a self-contained brand palette", () => {
  let dir: string;
  beforeEach(async () => {
    dir = await fs.mkdtemp(path.join(os.tmpdir(), "prism-theme-"));
    vi.spyOn(console, "log").mockImplementation(() => {});
    vi.spyOn(console, "warn").mockImplementation(() => {});
  });
  afterEach(async () => {
    vi.restoreAllMocks();
    await fs.rm(dir, { recursive: true, force: true });
  });

  async function run(opts: { primary?: string; darkPrimary?: string; set?: string[] }) {
    const out = path.join(dir, "prism-theme.css");
    await themeCommand({ ...opts, out });
    const css = await fs.readFile(out, "utf8");
    return {
      css,
      light: () => section(css, ":root {"),
      dark: () => section(css, ".dark,"),
      media: () => section(css, ':root:not([data-theme="light"])'),
    };
  }

  it.each<[string, { primary: string; darkPrimary?: string }]>([
    ["--primary + --dark-primary (teal, equal to the bundled defaults)", { primary: "#1db6a5", darkPrimary: "#1db6a5" }],
    ["--primary + --dark-primary (custom)", { primary: "#7c3aed", darkPrimary: "#a78bfa" }],
    ["--primary only", { primary: "#1db6a5" }],
  ])("%s: light and both dark sections carry the whole primary family", async (_name, opts) => {
    const { light, dark, media } = await run(opts);
    for (const read of [light, dark, media]) expect(Object.keys(read())).toEqual(expect.arrayContaining(FAMILY));
    expect(light().primary).toBe(opts.primary);
    expect(dark().primary).toBe(opts.darkPrimary ?? opts.primary);
    expect(media()).toEqual(dark());
  });

  it("--dark-primary only: dark sections carry the family, no empty light block", async () => {
    const { css, dark, media } = await run({ darkPrimary: "#1db6a5" });
    expect(Object.keys(dark())).toEqual(expect.arrayContaining(FAMILY));
    expect(media()).toEqual(dark());
    expect(css).not.toMatch(/\{\s*\}/);
  });

  it("never writes an empty block", async () => {
    const { css } = await run({ set: ["border=#123456"] });
    expect(css).not.toMatch(/\{\s*\}/);
  });
});
