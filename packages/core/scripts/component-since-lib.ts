/**
 * `metadata.since` in each component manifest: the CLI version the
 * component first shipped in. `pnpm version` stamps manifests that don't
 * have one yet with the version being released, so a component is "new"
 * for the whole minor it first shipped in.
 */

interface ManifestLike {
  metadata: { name: string; since?: string; [key: string]: unknown };
  [key: string]: unknown;
}

type Stamped<M extends ManifestLike> = M & { metadata: M["metadata"] & { since: string } };

/** "1.2.3-beta.1" -> "1.2": the release line a version belongs to. */
const minorLine = (version: string) => version.split(/[-+]/)[0]!.split(".").slice(0, 2).join(".");

/** New = not released yet (no `since`), or first shipped in the current minor. */
export function isNewComponent(since: string | undefined, currentVersion: string): boolean {
  return since === undefined || minorLine(since) === minorLine(currentVersion);
}

/**
 * The manifest with `metadata.since` set to `version` if it had none (placed
 * after `description`); otherwise the same manifest, untouched.
 */
export function stampSince<M extends ManifestLike>(manifest: M, version: string): Stamped<M> {
  if (manifest.metadata.since !== undefined) return manifest as Stamped<M>;
  const entries = Object.entries(manifest.metadata);
  const at = entries.findIndex(([key]) => key === "description") + 1 || entries.length;
  const metadata = Object.fromEntries([...entries.slice(0, at), ["since", version], ...entries.slice(at)]);
  return { ...manifest, metadata } as Stamped<M>;
}
