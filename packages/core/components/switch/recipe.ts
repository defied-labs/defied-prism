import { defineRecipe, token as t } from "@defied/prism-style-engine";

// Portable (ADR-0001 format 2): the checked look reaches the track and thumb
// through root -> slot rules (`_checked: { "slot:track": … }`), with no custom
// properties, color-mix() or calc(), so the same data drives native.
export default defineRecipe({
  name: "switch",
  format: 2,
  base: {
    display: "inline-flex",
    alignItems: "center",
    gap: t("space.2"),
    padding: "0",
    borderWidth: "0",
    borderRadius: t("radius.full"),
    backgroundColor: "transparent",
    color: t("color.fg"),
    fontFamily: t("font.sans"),
    // Vanilla CSS gives a form control the UA's weight; Tailwind (preflight) and
    // native inherit the parent's. Set, all three agree
    fontWeight: t("weight.regular"),
    lineHeight: t("leading.tight"),
    web: { cursor: "pointer" },
    _checked: { "slot:track": { backgroundColor: t("color.primary") } },
    _focusVisible: {
      outline: { width: t("focus.ring-width"), style: "solid", color: t("color.ring") },
      outlineOffset: t("focus.ring-offset"),
    },
    _disabled: { opacity: t("opacity.disabled"), web: { cursor: "not-allowed" } },
  },
  slots: {
    track: {
      position: "relative",
      display: "inline-flex",
      alignItems: "center",
      flexShrink: "0",
      boxSizing: "border-box",
      padding: "2px",
      borderRadius: t("radius.full"),
      backgroundColor: t("color.border-strong"),
      transition: [{ property: "backgroundColor", duration: t("duration.fast"), easing: t("easing.standard") }],
    },
    thumb: {
      display: "block",
      borderRadius: t("radius.full"),
      backgroundColor: t("color.bg"),
      boxShadow: t("shadow.sm"),
      transition: [{ property: "transform", duration: t("duration.fast"), easing: t("easing.standard") }],
    },
  },
  variants: {
    size: {
      sm: {
        fontSize: t("text.sm"),
        "slot:track": { width: "2rem", height: "1.125rem" },
        "slot:thumb": { width: "0.875rem", height: "0.875rem" },
        // Travel = track width - thumb - 2 x padding
        _checked: { "slot:thumb": { transform: [{ translateX: "0.875rem" }] } },
      },
      md: {
        fontSize: t("text.md"),
        "slot:track": { width: "2.75rem", height: "1.5rem" },
        "slot:thumb": { width: "1.25rem", height: "1.25rem" },
        _checked: { "slot:thumb": { transform: [{ translateX: "1.25rem" }] } },
      },
    },
  },
  defaultVariants: { size: "md" },
});
