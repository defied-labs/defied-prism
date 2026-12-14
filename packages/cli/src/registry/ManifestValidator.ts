import type { ComponentManifest } from "./ComponentManifest";
import { validateContract } from "./contract";
import { sanitizeText } from "./safety";

const RELEASE_VERSION = /^\d+\.\d+\.\d+(?:-[0-9A-Za-z.-]+)?$/;

// Older registries also carry "metadata.version": unused, so it's ignored
function validateSince(metadata: Record<string, unknown>) {
  const name = String(metadata.name);
  const { since } = metadata;
  if (since !== undefined && (typeof since !== "string" || !RELEASE_VERSION.test(since))) {
    throw new Error(
      `[prism] Component "${name}": "metadata.since" must be a release version like "0.3.0", got ${JSON.stringify(since)}.`,
    );
  }
}

const UNDECIDED_FIELDS = ["slot", "origin", "path", "property", "reason"] as const;

const isRecord = (v: unknown): v is Record<string, unknown> =>
  typeof v === "object" && v !== null && !Array.isArray(v);

/**
 * `portability` comes from registry JSON, so it's checked like any other
 * field before anything (e.g. a React Native target) relies on it. Absent
 * means an older registry: treat the component as not native-ready.
 */
function validatePortability(value: unknown, name: string) {
  const fail = (detail: string): never => {
    throw new Error(`[prism] Component "${name}": malformed "portability": ${detail}.`);
  };
  if (!isRecord(value)) fail("expected an object");
  const { native, undecided, webOnly } = value as Record<string, unknown>;
  if (native !== "ready" && native !== "unverified" && native !== "blocked") {
    fail('"native" must be "ready", "unverified" or "blocked"');
  }
  if (!Array.isArray(undecided)) fail('"undecided" must be an array');
  for (const entry of undecided as unknown[]) {
    if (!isRecord(entry) || UNDECIDED_FIELDS.some((f) => typeof entry[f] !== "string")) {
      fail(`every "undecided" entry needs string ${UNDECIDED_FIELDS.join(", ")}`);
    }
  }
  if ((native === "blocked") !== ((undecided as unknown[]).length > 0)) {
    fail('"native" is "blocked" exactly when something is undecided');
  }
  if (!isRecord(webOnly) || Object.values(webOnly).some((l) => !Array.isArray(l) || l.some((p) => typeof p !== "string"))) {
    fail('"webOnly" must map slots to lists of strings');
  }
}

export class ManifestValidator {
  static validate(data: unknown, componentName?: string): ComponentManifest {
    if (!data || typeof data !== "object") {
      throw new Error(
        `[prism] Malformed manifest for component "${componentName ?? "unknown"}": expected a JSON object.`,
      );
    }

    const manifest = data as Partial<ComponentManifest>;

    if (!manifest.metadata || typeof manifest.metadata !== "object") {
      throw new Error(
        `[prism] Malformed manifest for component "${componentName ?? "unknown"}": missing "metadata" block.`,
      );
    }

    if (!manifest.metadata.name) {
      throw new Error(
        `[prism] Malformed manifest for component "${componentName ?? "unknown"}": missing "metadata.name".`,
      );
    }

    validateSince(manifest.metadata as unknown as Record<string, unknown>);

    if (
      componentName &&
      manifest.metadata.name.toLowerCase() !== componentName.toLowerCase()
    ) {
      throw new Error(
        `[prism] Component name mismatch: requested "${componentName}", but manifest declares "${sanitizeText(String(manifest.metadata.name), 80)}".`,
      );
    }

    if (!manifest.compatibility || !Array.isArray(manifest.compatibility.frameworks)) {
      throw new Error(
        `[prism] Component "${manifest.metadata.name}" manifest is missing valid "compatibility.frameworks" array.`,
      );
    }

    const deps = manifest.registryDependencies;
    if (
      deps !== undefined &&
      (!Array.isArray(deps) || deps.some((d) => typeof d !== "string" || !/^[a-z][a-z0-9-]*$/.test(d)))
    ) {
      throw new Error(
        `[prism] Component "${manifest.metadata.name}": "registryDependencies" must be an array of component names.`,
      );
    }

    if (manifest.portability !== undefined) {
      validatePortability(manifest.portability, manifest.metadata.name);
    }

    if (manifest.contract !== undefined) {
      manifest.contract = validateContract(manifest.contract, manifest.metadata.name);
    }

    return data as ComponentManifest;
  }
}
