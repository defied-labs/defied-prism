/**
 * One recipe slot on React Native. Templates name the slot and pass states;
 * the slot resolves its own style, so no design value or text style ever
 * lives in a template (ADR §9.1).
 */
import { createContext, forwardRef, useContext, useEffect, useMemo, type ReactNode } from "react";
import { Animated, Platform, Pressable, type GestureResponderEvent, type PressableProps, type View } from "react-native";
import { type NativeRecipe, TEXT_PROPERTIES } from "@defied/prism-core/styles";

import { useEnv } from "./env";
import { nativeKeyframesFor } from "./keyframe-loop";
import { useKeyframes } from "./keyframes";
import { LayoutContext } from "./layout";
import { useTransitions } from "./motion";
import { flowOf, toNativeStyle } from "./style";
import { TextContext, TextMotionContext, useInheritedText, wrapStrings } from "./text";
import { useTextMotion } from "./text-motion";

export interface RecipeScopeValue {
  recipe: NativeRecipe;
  variants: Readonly<Record<string, string | boolean | undefined>>;
  /** States of the component's root element */
  root: ReadonlySet<string>;
}

const ScopeContext = createContext<RecipeScopeValue | null>(null);

/** Binds the slots below it to one component instance. */
export function RecipeScope({ children, ...value }: RecipeScopeValue & { children: ReactNode }) {
  const { recipe, variants, root } = value;
  const scope = useMemo(() => ({ recipe, variants, root }), [recipe, variants, root]);
  return <ScopeContext.Provider value={scope}>{children}</ScopeContext.Provider>;
}

const ROOT = "root";

/**
 * The web's data attributes as dataSet. Every slot element carries
 * variantData (data-<variant> for every value but false or unset), as the web
 * templates spread it on each; a part carries only data-part, as the web's
 * parts do (the web styles a part through its slot's attributes).
 */
export function webDataSet(variants: RecipeScopeValue["variants"], part?: string): Record<string, string> {
  if (part !== undefined) return { part };
  return Object.fromEntries(
    Object.entries(variants)
      .filter(([, value]) => value !== false && value != null)
      .map(([dimension, value]) => [dimension, String(value)]),
  );
}
const focusVisibleStyled = new WeakMap<NativeRecipe, Set<string>>();

/**
 * Slots whose focus-visible look the recipe owns (A1). The root's own states
 * arrive as `when.root`, a slot's as `when.self`.
 */
export function ownsFocusVisible(recipe: NativeRecipe, slot: string): boolean {
  let slots = focusVisibleStyled.get(recipe);
  if (!slots) {
    slots = new Set<string>();
    for (const rule of recipe.rules) {
      if (rule.when.root?.includes("focusVisible")) slots.add(ROOT);
      if (rule.when.self?.includes("focusVisible")) slots.add(rule.target.slot);
    }
    focusVisibleStyled.set(recipe, slots);
  }
  return slots.has(slot);
}

const AnimatedPressable = Animated.createAnimatedComponent(Pressable);

/** Key events as RN Windows/macOS and react-native-web deliver them */
export interface SlotKeyEvent {
  nativeEvent: { key: string; altKey?: boolean; ctrlKey?: boolean; metaKey?: boolean };
  target: unknown;
  currentTarget: unknown;
  preventDefault(): void;
}

type KeyHandler = ((e: SlotKeyEvent) => void) | null | undefined;

/**
 * react-native-web activates Enter on every role but Space only on button
 * and menuitem; a switch or checkbox must toggle on Space too (their
 * contract.keyboard). Native platforms activate through their own
 * accessibility stack and are verified on devices.
 */
function spaceActivation(props: Omit<SlotProps, "name">): { onKeyDown?: KeyHandler; onKeyUp?: KeyHandler } {
  const { role, onPress, disabled } = props;
  if (Platform.OS !== "web" || !onPress || disabled || role === "button" || role === "menuitem") return {};
  const isSpace = (e: SlotKeyEvent) => e.nativeEvent.key === " " || e.nativeEvent.key === "Spacebar";
  return {
    onKeyDown: (e) => {
      props.onKeyDown?.(e);
      if (isSpace(e)) e.preventDefault(); // no page scroll, as a button
    },
    onKeyUp: (e) => {
      props.onKeyUp?.(e);
      if (isSpace(e) && e.target === e.currentTarget) onPress(e as unknown as GestureResponderEvent);
    },
  };
}

/**
 * Whether a press event was cancelled. Real RN press events have
 * isDefaultPrevented(); react-native-web hands keyboard presses over as
 * DOM events, which only have defaultPrevented.
 */
export function defaultPrevented(event: { isDefaultPrevented?: () => boolean; defaultPrevented?: boolean }): boolean {
  return typeof event.isDefaultPrevented === "function" ? event.isDefaultPrevented() : Boolean(event.defaultPrevented);
}

export interface SlotProps extends Omit<PressableProps, "style" | "children"> {
  name: string;
  part?: string;
  /** States of this slot instance, for repeated slots */
  self?: ReadonlySet<string>;
  /** Renders a Pressable (the focusable, pressable element) instead of a View */
  pressable?: boolean;
  /**
   * `data-*` attributes on react-native-web (`{ state: "pressed" }` renders
   * `data-state="pressed"`); React Native drops it. Templates publish the
   * same data-state and data-slot the web templates do.
   */
  dataSet?: Readonly<Record<string, string>>;
  /** Keyboard events: RN Windows/macOS and react-native-web; ignored elsewhere */
  onKeyDown?: KeyHandler;
  onKeyUp?: KeyHandler;
  children?: ReactNode;
}

export const Slot = forwardRef<View, SlotProps>(function Slot(
  { name, part, self, pressable = false, children, ...rest },
  ref,
) {
  const scope = useContext(ScopeContext);
  if (!scope) throw new Error(`[prism] <Slot name="${name}"> needs a <RecipeScope> above it.`);
  const env = useEnv();
  const inherited = useInheritedText();
  const parentFlow = useContext(LayoutContext);
  const parentTextMotion = useContext(TextMotionContext);

  const resolved = env.cache.resolve({
    recipe: scope.recipe,
    slot: name,
    part,
    variants: scope.variants,
    root: scope.root,
    self,
    tokens: env.tokens,
    theme: env.theme,
    inherited,
    reducedMotion: env.reducedMotion,
  });
  const { style: base, dropped } = useMemo(
    () => toNativeStyle(resolved.box, { parentFlow, textAlign: inherited.textAlign, capabilities: env.capabilities }),
    [resolved, parentFlow, inherited.textAlign, env.capabilities],
  );
  const animationsDropped = resolved.motion.animations.length > 0 && env.capabilities.animation === "drop";
  const textTransitionsDropped =
    env.capabilities.textTransition === "drop" && resolved.motion.transitions.some((t) => TEXT_PROPERTIES.has(t.property));
  const textMotion = useTextMotion(resolved, parentTextMotion, env.animate && !textTransitionsDropped);

  const { report, platform } = env;
  const recipeName = scope.recipe.name;
  useEffect(() => {
    const target = part ? `${name}.${part}` : name;
    for (const property of dropped) report({ recipe: recipeName, slot: target, property, platform });
    if (animationsDropped) report({ recipe: recipeName, slot: target, property: "animation", platform });
    if (textTransitionsDropped) report({ recipe: recipeName, slot: target, property: "textTransition", platform });
  }, [dropped, animationsDropped, textTransitionsDropped, report, platform, recipeName, name, part]);

  const transitioned = useTransitions(base, resolved.motion.transitions, env.animate);
  // The native driver on Android and iOS for a slot whose recipe never
  // transitions a box property; Windows and macOS stay on the JS driver
  const nativeKeyframes = nativeKeyframesFor(Platform.OS, scope.recipe, name, part);
  const keyframes = useKeyframes(transitioned, base, resolved.motion.animations, env.animate && !animationsDropped, nativeKeyframes);
  const style = keyframes.style;
  // What a driver can't play is a reduced effect too, never silent
  const unplayed = keyframes.dropped.join("; ");
  const unplayedText = textTransitionsDropped ? "" : textMotion.unplayable.join(", ");
  useEffect(() => {
    const target = part ? `${name}.${part}` : name;
    if (unplayed) report({ recipe: recipeName, slot: target, property: "animation", platform, detail: unplayed });
    if (unplayedText) {
      report({ recipe: recipeName, slot: target, property: "textTransition", platform, detail: `${unplayedText} can't animate on React Native` });
    }
  }, [unplayed, unplayedText, report, platform, recipeName, name, part]);
  const content = (
    <TextContext.Provider value={resolved.text}>
      <TextMotionContext.Provider value={textMotion.motion}>
        <LayoutContext.Provider value={flowOf(resolved.box.display)}>{wrapStrings(children)}</LayoutContext.Provider>
      </TextMotionContext.Provider>
    </TextContext.Provider>
  );
  // The web spreads data-<variant> after the rest, so the variant wins
  // (react-native-web reads dataSet; React Native's types don't know it and RN drops it)
  const web = { dataSet: { ...rest.dataSet, ...webDataSet(scope.variants, part) } } as object;

  if (pressable) {
    // RN Windows draws a system focus rect over the recipe's own ring (A1)
    const platformFocus = ownsFocusVisible(scope.recipe, name) ? ({ enableFocusRing: false } as object) : {};
    // A disabled control leaves the tab order, as a disabled web button does
    const focusable = rest.focusable ?? !rest.disabled;
    return (
      <AnimatedPressable
        {...rest}
        {...spaceActivation(rest)}
        {...platformFocus}
        focusable={focusable}
        {...web}
        ref={ref as never}
        style={style}
      >
        {content}
      </AnimatedPressable>
    );
  }
  return (
    <Animated.View {...(rest as object)} {...web} ref={ref as never} style={style}>
      {content}
    </Animated.View>
  );
});
