/**
 * What each platform renders faithfully (spike amendment A3). Recipes stay
 * platform-free (D7); the runtime drops decorative properties a platform
 * renders wrong and reports each drop, so reduced effects are visible, never
 * silent (R3).
 */

export type Support = "supported" | "drop";

export interface Capabilities {
  /** Box shadows; RN Windows 0.85 draws them square, ignoring borderRadius. */
  boxShadow: Support;
  /** Keyframe animations, driven by keyframes.ts over Animated */
  animation: Support;
  /** Transitions of text properties (color, fontSize, …), run by text-motion.ts into PrismText */
  textTransition: Support;
}

/** Only drops measured on a device are listed; anything else is supported. */
const BY_PLATFORM: Record<string, Partial<Capabilities>> = {
  windows: { boxShadow: "drop" },
};

const DEFAULTS: Capabilities = { boxShadow: "supported", animation: "supported", textTransition: "supported" };

export function capabilitiesFor(platform: string, overrides: Partial<Capabilities> = {}): Capabilities {
  for (const [key, value] of Object.entries(overrides)) {
    if (!Object.hasOwn(DEFAULTS, key)) throw new Error(`[prism] Unknown capability ${JSON.stringify(key)}.`);
    if (value !== "supported" && value !== "drop") {
      throw new Error(`[prism] Capability ${key} must be "supported" or "drop", got ${JSON.stringify(value)}.`);
    }
  }
  return { ...DEFAULTS, ...BY_PLATFORM[platform], ...overrides };
}

export interface ReducedEffect {
  recipe: string;
  slot: string;
  property: keyof Capabilities;
  platform: string;
  /** Why, when the platform supports the property but not this use of it */
  detail?: string;
}

export type ReducedEffectReporter = (effect: ReducedEffect) => void;

/** Passes each recipe, slot, property and reason on once: a report, not a stream per re-render. */
export function reportOnce(report: ReducedEffectReporter): ReducedEffectReporter {
  const seen = new Set<string>();
  return (effect) => {
    const key = JSON.stringify([effect.recipe, effect.slot, effect.property, effect.detail ?? null]);
    if (seen.has(key)) return;
    seen.add(key);
    report(effect);
  };
}

export const warnReducedEffect = (warn: (message: string) => void = console.warn): ReducedEffectReporter => (effect) =>
  warn(
    `[prism] ${effect.platform}: dropped ${effect.property} on ${effect.recipe} ${effect.slot} ` +
      (effect.detail ? `(${effect.detail}).` : "(not rendered faithfully on this platform)."),
  );
