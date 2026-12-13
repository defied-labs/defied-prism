/**
 * Text transitions. A slot's text lives in PrismText, outside the box
 * driver, so its transitions run here and reach PrismText through
 * TextMotionContext.
 *
 * CSS semantics kept: a transition animates the element's own computed value,
 * and descendants that don't set the property inherit it frame by frame. A
 * slot that sets the property itself stops the inheritance. Line height is a
 * ratio, inherited as a ratio: every slot paints its own ratio times its own
 * font size, so it follows an animated font size and never another slot's
 * pixels.
 */
import { Animated } from "react-native";
import { type ResolvedStyle, TEXT_PROPERTIES } from "@defied/prism-core/styles";

import { useTransitions } from "./motion";
import { textStyle } from "./text";

/** The text properties Animated can blend; the rest (weight, family, a line-height ratio) snap */
const ANIMATABLE = new Set(["color", "fontSize", "letterSpacing"]);

export type TextMotion = Readonly<Record<string, unknown>>;

const inFlight = (value: unknown) => typeof value === "object" && value !== null;

export interface TextMotionResult {
  /** What PrismText and the slots below paint instead of the static text, or null */
  motion: TextMotion | null;
  /** Text properties the recipe transitions that can't animate here */
  unplayable: string[];
}

export function useTextMotion(resolved: ResolvedStyle, parent: TextMotion | null, enabled: boolean): TextMotionResult {
  const transitions = resolved.motion.transitions.filter((t) => ANIMATABLE.has(t.property));
  const own = useTransitions(textStyle(resolved.text) as Record<string, unknown>, transitions, enabled);
  const owned = new Set(resolved.ownText);
  const out: Record<string, unknown> = {};
  for (const [key, value] of Object.entries(own)) {
    if (key === "lineHeight") continue;
    if (inFlight(value)) out[key] = value;
    else if (parent && key in parent && !owned.has(key)) out[key] = parent[key];
  }
  if (inFlight(out.fontSize)) {
    out.lineHeight = Animated.multiply(out.fontSize as Animated.Animated, resolved.text.lineHeight);
  }
  const unplayable = resolved.motion.transitions
    .map((t) => t.property)
    .filter((p) => TEXT_PROPERTIES.has(p) && !ANIMATABLE.has(p));
  return { motion: Object.keys(out).length ? out : null, unplayable };
}
