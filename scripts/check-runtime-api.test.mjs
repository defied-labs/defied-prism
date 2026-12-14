// Runs scripts/check-runtime-api.mjs as a process against throwaway
// workspaces (real files: built-package stand-ins, .tsx/.vue templates, CLI
// source), and against this repository. `node --test scripts/`
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import os from "node:os";
import path from "node:path";
import { afterEach, test } from "node:test";

const script = path.join(import.meta.dirname, "check-runtime-api.mjs");
const repo = path.join(import.meta.dirname, "..");
const temps = [];
afterEach(() => {
  for (const dir of temps.splice(0)) rmSync(dir, { recursive: true, force: true });
});

const CORE_JS = `export function slotClass() {}\nexport const variantData = 1;\nexport function useNew() {}\n`;
const CORE_DTS = `export declare function slotClass(): void;\nexport declare const variantData: number;\nexport declare function useNew(): void;\nexport interface StyleSlots { root: string }\n`;

/** A minimal workspace laid out like this repo, with dist already built. */
function fixture() {
  const root = mkdtempSync(path.join(os.tmpdir(), "runtime-api-test-"));
  temps.push(root);
  const files = {
    "packages/core/package.json": JSON.stringify({
      name: "@defied/prism-core",
      version: "1.0.0",
      exports: { ".": "./index.ts" },
      publishConfig: { exports: { ".": { types: "./dist/index.d.ts", import: "./dist/index.js" } } },
    }),
    "packages/core/dist/index.js": CORE_JS,
    "packages/core/dist/index.d.ts": CORE_DTS,
    "packages/tokens/package.json": JSON.stringify({
      name: "@defied/prism-tokens",
      version: "1.0.0",
      publishConfig: { exports: { "./tokens.css": "./dist/tokens.css" } },
    }),
    "packages/tokens/dist/tokens.css": ":root { --prism-x: 1px; }\n",
    "packages/core/components/badge/templates/react/Badge.tsx":
      'import { slotClass, type StyleSlots } from "@defied/prism-core";\nimport { useState } from "react";\nconst slots: StyleSlots = {{STYLE_SLOTS}};\nexport const Badge = () => slotClass(slots, useState);\n',
    "packages/core/components/badge/templates/vue/Badge.vue":
      '<script setup lang="ts">\nimport { variantData } from "@defied/prism-core";\nconst slots = {{STYLE_SLOTS}};\n</script>\n<template><span :data-v="variantData" /></template>\n',
    "packages/cli/src/init.ts": 'export const line = `@import "@defied/prism-tokens/tokens.css";`;\n',
  };
  for (const [rel, content] of Object.entries(files)) write(root, rel, content);
  return root;
}

function write(root, rel, content) {
  const file = path.join(root, rel);
  mkdirSync(path.dirname(file), { recursive: true });
  writeFileSync(file, content);
}

function run(root, ...flags) {
  const lock = path.join(root, "runtime-api.lock.json");
  const result = spawnSync(process.execPath, [script, "--root", root, "--lock", lock, ...flags], { encoding: "utf8" });
  return { ...result, lock: existsSync(lock) ? JSON.parse(readFileSync(lock, "utf8")).modules : null };
}

test("--update records value, type, .vue and injected CSS imports; the check then passes", () => {
  const root = fixture();
  const updated = run(root, "--update");
  assert.equal(updated.status, 0, updated.stderr);
  assert.deepEqual(updated.lock, {
    "@defied/prism-core": { values: ["slotClass", "variantData"], types: ["StyleSlots"] },
    "@defied/prism-tokens/tokens.css": { values: [], types: [] },
  });
  assert.equal(run(root).status, 0);
});

test("fails when a locked value export is removed from the runtime entry", () => {
  const root = fixture();
  run(root, "--update");
  write(root, "packages/core/dist/index.js", CORE_JS.replace("export function slotClass() {}\n", ""));
  const { status, stderr } = run(root);
  assert.equal(status, 1);
  assert.match(stderr, /slotClass from "@defied\/prism-core": not exported at runtime/);
});

test("fails when a value imported only by a .vue template is removed", () => {
  const root = fixture();
  run(root, "--update");
  write(root, "packages/core/dist/index.js", CORE_JS.replace("export const variantData = 1;\n", ""));
  const { status, stderr } = run(root);
  assert.equal(status, 1);
  assert.match(stderr, /variantData from "@defied\/prism-core": not exported at runtime/);
});

test("fails when a locked type is removed from the declarations, or a value becomes type-only there", () => {
  const root = fixture();
  run(root, "--update");
  write(
    root,
    "packages/core/dist/index.d.ts",
    CORE_DTS.replace("export interface StyleSlots { root: string }\n", "").replace(
      "export declare function slotClass(): void;",
      "export interface slotClass {}",
    ),
  );
  const { status, stderr } = run(root);
  assert.equal(status, 1);
  assert.match(stderr, /type StyleSlots from "@defied\/prism-core": not exported by index\.d\.ts/);
  assert.match(stderr, /slotClass from "@defied\/prism-core": not a value export in index\.d\.ts/);
});

test("fails when a locked file export disappears from the exports map", () => {
  const root = fixture();
  run(root, "--update");
  write(root, "packages/tokens/package.json", JSON.stringify({ name: "@defied/prism-tokens", version: "2.0.0", publishConfig: { exports: {} } }));
  const { status, stderr } = run(root);
  assert.equal(status, 1);
  assert.match(stderr, /"\.\/tokens\.css" is not in @defied\/prism-tokens's exports map/);
});

test("a new template import fails until recorded; --update only ever adds", () => {
  const root = fixture();
  run(root, "--update");
  // Badge now imports useNew and no longer imports slotClass or StyleSlots.
  write(root, "packages/core/components/badge/templates/react/Badge.tsx", 'import { useNew } from "@defied/prism-core";\nexport const Badge = () => useNew({{STYLE_SLOTS}});\n');
  const before = run(root);
  assert.equal(before.status, 1);
  assert.match(before.stderr, /run with --update to record new imports\):\n\s+useNew from "@defied\/prism-core"/);

  const after = run(root, "--update");
  assert.equal(after.status, 0, after.stderr);
  assert.deepEqual(after.lock["@defied/prism-core"], { values: ["slotClass", "useNew", "variantData"], types: ["StyleSlots"] });
});

test("this repository: every locked import is exported by the built runtime packages", { skip: !existsSync(path.join(repo, "packages/core/dist")) && "build the packages first" }, () => {
  const result = spawnSync(process.execPath, [script], { encoding: "utf8" });
  assert.equal(result.status, 0, result.stderr);
  assert.match(result.stdout, /✓ Runtime API/);
});
