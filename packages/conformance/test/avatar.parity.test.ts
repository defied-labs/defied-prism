import { describeParity } from "./component";
import { spec } from "./specs/avatar";

/**
 * ADR-0001 D8 V9 for Avatar: the root, the image and the initials agree with
 * the browser in every size and shape, both themes, and every status the
 * template renders: loading (the fallback; the hidden image has no box, so
 * it isn't compared), loaded from cache (no fade), revealed
 * (data-state="open": the fade-in, its keyframes, duration and easing) and
 * fallback; under reduced motion the fade's duration token is 0ms on both
 * sides. The image's 100% width and height resolve against the root's
 * content box (no border or padding, so its declared size).
 */
describeParity(spec, {
  compared: 1260,
  negative: {
    // The fade starts half visible and runs slow; the root's text color is
    // the page's foreground, which the image and the initials inherit
    wrong: (n) => ({
      ...n,
      keyframes: { ...n.keyframes, "fade-in": [{ offset: 0, opacity: 0.5 }] },
      rules: n.rules.map((r) => {
        if (r.target.slot === "image" && r.when.self?.includes("open")) {
          return { ...r, style: { ...r.style, animation: [{ keyframes: "fade-in", duration: "{duration.slow}", easing: "{easing.standard}" }] } };
        }
        if (r.target.slot === "root" && !r.target.part && r.style.color) return { ...r, style: { ...r.style, color: "{color.fg}" } };
        return r;
      }),
    }),
    expected: {
      // Revealed without reduced motion (10). Under it the fade is 0ms, over at
      // once: the browser lists no frames and parity.ts expects none either
      "image.animationKeyframes": 10,
      // Revealed without reduced motion (10): under it both durations are 0s
      "image.animationDuration": 10,
      // Every combination (42), every image with a box (22: loaded and revealed, the hidden one while loading has none), every rendered fallback (20: loading and fallback)
      "root.color": 42,
      "image.color": 22,
      "fallback.color": 20,
    },
  },
});
