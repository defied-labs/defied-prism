import type { ComponentManifest } from "./ComponentManifest";
import { sanitizeText } from "./safety";

/** Undecided declarations listed in full before the rest are counted. */
const LISTED = 12;

export interface NativeInstallCheck {
  /** Why the component can't be installed for React Native. */
  error?: string;
  /** Installable, but something the developer should know. */
  warning?: string;
}

function describeUndecided(manifest: ComponentManifest): string {
  const undecided = manifest.portability?.undecided ?? [];
  const lines = undecided.slice(0, LISTED).map(({ slot, origin, path, property, reason }) => {
    // Registry text: one line each, no escape sequences
    const where = [slot, origin, path].filter(Boolean).map((part) => sanitizeText(part, 80)).join(" › ");
    return `  - ${where}: ${sanitizeText(property, 80)} (${sanitizeText(reason)})`;
  });
  if (undecided.length > LISTED) lines.push(`  …and ${undecided.length - LISTED} more`);
  return lines.join("\n");
}

/**
 * Whether `prism add` can install a component for React Native (ADR-0001
 * §10). Blocked components and components without an RN template are
 * refused; "unverified" ones (portable, no parity test yet) install with a
 * warning. A manifest without portability comes from an older registry and
 * says nothing about native, so it's refused too.
 */
export function checkNativeInstallable(manifest: ComponentManifest): NativeInstallCheck {
  const name = sanitizeText(String(manifest.metadata.name), 80);
  const portability = manifest.portability;
  if (!portability) {
    return {
      error: `[prism] "${name}" comes from a registry without portability data, so it can't be installed for React Native.`,
    };
  }
  if (portability.native === "blocked") {
    const count = portability.undecided.length;
    return {
      error:
        `[prism] "${name}" isn't available for React Native yet: its recipe has ${count} ` +
        `declaration${count === 1 ? "" : "s"} with no native equivalent decided:\n${describeUndecided(manifest)}`,
    };
  }
  if (!manifest.compatibility.frameworks.some((f) => f.framework === "react-native")) {
    return { error: `[prism] "${name}" is portable but has no React Native template yet.` };
  }
  if (portability.native === "unverified") {
    return {
      warning: `"${name}" has no web/native parity test yet: its native styles aren't verified against the browser.`,
    };
  }
  return {};
}
