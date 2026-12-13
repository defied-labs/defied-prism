/**
 * The native recipe contract (ADR-0001 Contracts §2, §6, §7). The compiler
 * (`lowerRecipeNative` in the private style-engine) emits a `NativeRecipe`;
 * `resolveRecipe` turns it into plain values for one element. Kept in core so
 * every native runtime can consume it; a core test holds the compiler's
 * output to these types.
 */
import type { Bezier, NativeFrame, NativeShadowLayer, NativeTokens } from "@defied/prism-tokens";

export interface TransitionSpec {
  property: string;
  duration: string;
  easing?: string | Bezier;
  delay?: string;
}

export interface AnimationSpec {
  keyframes: string;
  duration: string;
  easing?: string | Bezier;
  delay?: string;
  iterations?: number | "infinite";
  direction?: "normal" | "reverse" | "alternate" | "alternate-reverse";
  fill?: "none" | "forwards" | "backwards" | "both";
}

export interface ShadowLayer {
  x: string;
  y: string;
  blur?: string;
  spread?: string;
  color: string;
}

export interface OutlineSpec {
  width: string;
  style: "solid" | "dashed" | "dotted";
  color: string;
}

export type TransformOp =
  | { translateX: string }
  | { translateY: string }
  | { scale: number }
  | { scaleX: number }
  | { scaleY: number }
  | { rotate: string };

export type NativeValue = string | TransitionSpec[] | AnimationSpec[] | ShadowLayer[] | OutlineSpec | TransformOp[];

export interface NativeRule {
  target: { slot: string; part?: string };
  /** Every condition present must hold. States are named without "_": "checked", "focusVisible". */
  when: { variants?: Record<string, string>; root?: string[]; self?: string[] };
  /** Portable declarations, camelCase; `placeholderColor` stands for `_placeholder: { color }`. */
  style: Record<string, NativeValue>;
}

export interface NativeRecipe {
  format: 1;
  name: string;
  /** dimension -> declared values, so an unknown value throws instead of matching nothing. */
  variants: Record<string, string[]>;
  defaultVariants: Record<string, string>;
  /** In vanilla-CSS cascade order: specificity, then stylesheet order. */
  rules: NativeRule[];
  /** Only the keyframes this recipe references. */
  keyframes: Record<string, readonly NativeFrame[]>;
}

/**
 * Text properties an element passes to its descendants, fully resolved. The
 * effective values, not just the ones this element sets: a child's
 * `inherited` is its parent's `ResolvedStyle.text`.
 */
export interface InheritedText {
  fontSize: number;
  /** Ratio of the font size, like a unitless CSS line-height. */
  lineHeight: number;
  color: string;
  /** null: the platform's system font */
  fontFamily: string | null;
  /** "100"-"900" */
  fontWeight: string;
  letterSpacing: number;
  fontStyle?: "normal" | "italic";
  textAlign?: "left" | "right" | "center" | "justify";
  textTransform?: "none" | "uppercase" | "lowercase" | "capitalize";
  textDecorationLine?: "none" | "underline" | "line-through";
}

export interface ResolveInput {
  /**
   * Missing dimensions take the recipe's defaults. `true` matches "true";
   * `false` selects no value of the dimension, as on the web, where
   * variantData() writes no attribute for it.
   */
  variants: Record<string, string | boolean | undefined>;
  /** States of the root element */
  root: ReadonlySet<string>;
  /** States of this slot instance (repeated slots, such as list items) */
  self?: ReadonlySet<string>;
  tokens: NativeTokens;
  theme: string;
  inherited: InheritedText;
  /** Duration tokens become 0ms, as in tokens.css; literal durations still run. */
  reducedMotion: boolean;
}

export interface ResolvedTransition {
  property: string;
  duration: number;
  easing: Bezier;
  delay: number;
}

export interface ResolvedAnimation {
  keyframes: readonly NativeFrame[];
  duration: number;
  easing: Bezier;
  delay: number;
  iterations: number | "infinite";
  direction: NonNullable<AnimationSpec["direction"]>;
  fill: NonNullable<AnimationSpec["fill"]>;
}

export interface ResolvedStyle {
  /**
   * Box properties with CSS-agnostic names and plain values: dp numbers,
   * "%"/"auto" strings, `#rrggbbaa` colors, shadow layers, transform ops.
   * `display` keeps "inline-flex" / "block" / "inline-block": mapping those
   * to a platform needs the parent, so it's the runtime's job.
   */
  box: Record<string, unknown>;
  /** The effective inheritable text for this element and its descendants. */
  text: InheritedText;
  /**
   * Text properties this element declares itself; the rest of `text` is
   * inherited. A runtime animating inherited text needs the difference: an
   * element that sets a property doesn't follow its parent's transition.
   */
  ownText: readonly string[];
  motion: { transitions: ResolvedTransition[]; animations: ResolvedAnimation[] };
  placeholderColor?: string;
}

export type { NativeShadowLayer };
