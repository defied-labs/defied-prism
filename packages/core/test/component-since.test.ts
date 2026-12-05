import { readFileSync, readdirSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";

import { isNewComponent, stampSince } from "../scripts/component-since-lib";

const coreDir = path.resolve(import.meta.dirname, "..");

describe("isNewComponent", () => {
  it("is new when unreleased (no since)", () => {
    expect(isNewComponent(undefined, "0.3.0")).toBe(true);
  });

  it("is new for the whole minor it first shipped in", () => {
    expect(isNewComponent("0.3.0", "0.3.0")).toBe(true);
    expect(isNewComponent("0.3.0", "0.3.12")).toBe(true);
    expect(isNewComponent("0.3.2", "0.3.5")).toBe(true);
    expect(isNewComponent("0.3.0", "0.3.1-beta.2")).toBe(true);
  });

  it("is no longer new on the next minor or major", () => {
    expect(isNewComponent("0.2.0", "0.3.0")).toBe(false);
    expect(isNewComponent("1.2.0", "1.3.0")).toBe(false);
    expect(isNewComponent("1.0.0", "2.0.0")).toBe(false);
    // Major.minor must match exactly, not by prefix
    expect(isNewComponent("0.3.0", "0.30.0")).toBe(false);
  });
});

describe("stampSince", () => {
  const manifest = {
    metadata: { name: "meter", displayName: "Meter", description: "d", type: "primitive" },
    compatibility: { frameworks: [] },
  };

  it("adds since after description without mutating the input", () => {
    const stamped = stampSince(manifest, "0.3.0");
    expect(stamped.metadata.since).toBe("0.3.0");
    expect(Object.keys(stamped.metadata)).toEqual(["name", "displayName", "description", "since", "type"]);
    expect(stamped.compatibility).toBe(manifest.compatibility);
    expect("since" in manifest.metadata).toBe(false);
  });

  it("never re-stamps a released component", () => {
    const released = stampSince(manifest, "0.3.0");
    expect(stampSince(released, "0.4.0")).toBe(released);
  });

  it("a component stamped this release is new now and old after the next minor", () => {
    const { since } = stampSince(manifest, "0.3.0").metadata;
    expect(isNewComponent(since, "0.3.0")).toBe(true);
    expect(isNewComponent(since, "0.4.0")).toBe(false);
  });
});

describe("registry manifests", () => {
  const manifests = readdirSync(path.join(coreDir, "components"), { withFileTypes: true })
    .filter((entry) => entry.isDirectory())
    .map((entry) => ({
      name: entry.name,
      metadata: JSON.parse(readFileSync(path.join(coreDir, "components", entry.name, "manifest.json"), "utf8"))
        .metadata as Record<string, unknown>,
    }));

  it("released components carry since, and none carries the removed version", () => {
    for (const { name, metadata } of manifests) {
      expect(metadata.version, name).toBeUndefined();
      if (metadata.since !== undefined) expect(metadata.since, name).toMatch(/^\d+\.\d+\.\d+/);
    }
  });

  it("header first shipped in 0.2.0; the original components in 0.1.0", () => {
    const since = Object.fromEntries(manifests.map((m) => [m.name, m.metadata.since]));
    expect(since.header).toBe("0.2.0");
    expect(since.button).toBe("0.1.0");
  });
});
