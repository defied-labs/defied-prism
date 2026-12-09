/**
 * The baseline transition driver over the built-in Animated API (spike A4:
 * it runs on Windows, where Reanimated doesn't). Templates never touch it;
 * `Slot` runs it on whatever the recipe transitions.
 *
 * Two spike bugs shape it:
 * 1. Retarget during render, so the interpolation painted this render
 *    already runs old -> new; the effect only starts the clock.
 * 2. A fresh Animated.Value per retarget: resetting the shared one would
 *    repaint the interpolation still on screen at its start value.
 * New here: an interrupted transition restarts from the value on screen
 * (tracked through a listener), not from the previous target.
 */
import { useEffect, useRef } from "react";
import { Animated, Easing } from "react-native";
import type { ResolvedTransition } from "@defied/prism-core/styles";

import { applyTracks, blend, blendable, planTracks, type Animatable } from "./motion-plan";

interface Entry {
  anim: Animated.Value;
  from: Animatable;
  to: Animatable;
  transition: ResolvedTransition;
  /** Eased progress last painted, kept current by a listener */
  progress: number;
  /** Set in render, started (and cleared) by the effect */
  pending: boolean;
  /** The superseded value, stopped by the effect */
  previous?: Animated.Value;
}

function settled(target: Animatable, transition: ResolvedTransition): Entry {
  return { anim: new Animated.Value(1), from: target, to: target, transition, progress: 1, pending: false };
}

function moving(from: Animatable, to: Animatable, transition: ResolvedTransition): Entry {
  return { anim: new Animated.Value(0), from, to, transition, progress: 0, pending: true };
}

const animates = (t: ResolvedTransition) => t.duration > 0 || t.delay > 0;

function output(entry: Entry): unknown {
  if (entry.from === entry.to || !blendable(entry.from, entry.to)) return entry.to;
  return entry.anim.interpolate({ inputRange: [0, 1], outputRange: [entry.from, entry.to] as number[] | string[] });
}

function start(entry: Entry) {
  entry.previous?.stopAnimation();
  entry.previous = undefined;
  entry.pending = false;
  entry.anim.addListener(({ value }) => {
    entry.progress = value;
  });
  const { duration, delay, easing } = entry.transition;
  Animated.timing(entry.anim, {
    toValue: 1,
    duration,
    delay,
    easing: Easing.bezier(...easing),
    useNativeDriver: false,
  }).start();
}

/**
 * @param enabled false when no driver should run (PrismProvider animate=false);
 *   reduced motion arrives as zero durations from the resolver.
 */
export function useTransitions(
  style: Readonly<Record<string, unknown>>,
  transitions: readonly ResolvedTransition[],
  enabled: boolean,
): Record<string, unknown> {
  // Animation state is per-instance and frame-driven: a mutable ref is the
  // honest model; nothing here flows into React state.
  const entries = useRef(new Map<string, Entry>());
  // Length of the last committed transform; null before the first commit
  const committedTransform = useRef<number | null>(null);
  const map = entries.current;
  const transformLength = ((style.transform ?? []) as unknown[]).length;
  const tracks = enabled ? planTracks(style, transitions, new Set(map.keys()), committedTransform.current === 0) : [];

  const live = new Set(tracks.map((t) => t.key));
  for (const [key, entry] of map) {
    if (!live.has(key)) {
      entry.anim.stopAnimation();
      map.delete(key);
    }
  }

  const values = new Map<string, unknown>();
  for (const track of tracks) {
    const entry = map.get(track.key);
    if (!entry) {
      map.set(
        track.key,
        track.enter !== undefined && animates(track.transition) && blendable(track.enter, track.target)
          ? moving(track.enter, track.target, track.transition)
          : settled(track.target, track.transition),
      );
    } else if (entry.to !== track.target) {
      const current = blend(entry.from, entry.to, entry.progress);
      map.set(track.key, {
        ...(animates(track.transition) && blendable(current, track.target)
          ? moving(current, track.target, track.transition)
          : settled(track.target, track.transition)),
        // A pending entry never started (its render may have been discarded):
        // the value on screen is still the one before it
        previous: entry.pending ? entry.previous : entry.anim,
      });
    }
    values.set(track.key, output(map.get(track.key)!));
  }

  useEffect(() => {
    committedTransform.current = transformLength;
    for (const entry of map.values()) {
      if (entry.pending) start(entry);
      else if (entry.previous) {
        entry.previous.stopAnimation();
        entry.previous = undefined;
      }
    }
  });

  useEffect(
    () => () => {
      for (const entry of map.values()) entry.anim.stopAnimation();
      map.clear();
    },
    [map],
  );

  return values.size ? applyTracks(style, values) : { ...style };
}
