import { defineRecipe, token as t } from "@defied/prism-style-engine";

const tone = (name: "primary" | "secondary" | "destructive") => ({
  background: t(`color.${name}`),
  color: t(`color.${name}-fg`),
  borderColor: "transparent",
  _hover: { background: t(`color.${name}-hover`) },
  _active: { background: t(`color.${name}-active`) },
});

const size = (
  box: "xs" | "sm" | "md" | "lg" | "xl",
  fontSize: "sm" | "md" | "lg" | "xl",
  radius: "sm" | "md" | "lg",
) => ({
  width: t(`control.${box}`),
  height: t(`control.${box}`),
  fontSize: t(`text.${fontSize}`),
  borderRadius: t(`radius.${radius}`),
});

const motion = (property: string) => ({ property, duration: t("duration.fast"), easing: t("easing.standard") });

// Portable (ADR-0001 format 2): pointer and text-selection details live in
// `web`; transitions, the focus ring and the spinner are structured values,
// and the spinner's open side is per-side border colors, so the same data
// drives native.
export default defineRecipe({
  name: "icon-button",
  format: 2,
  base: {
    position: "relative",
    display: "inline-flex",
    alignItems: "center",
    justifyContent: "center",
    flexShrink: "0",
    boxSizing: "border-box",
    padding: "0",
    borderWidth: "1px",
    borderStyle: "solid",
    lineHeight: "1",
    // Vanilla CSS gives a form control the UA's weight; Tailwind (preflight) and
    // native inherit the parent's. Set, all three agree
    fontWeight: t("weight.regular"),
    web: { userSelect: "none", cursor: "pointer" },
    // Icon button sets no box-shadow (format 1's box-shadow entry animated only
    // a shadow added through className), and native can't animate one
    transition: [motion("backgroundColor"), motion("borderColor"), motion("color")],
    _focusVisible: {
      outline: { width: t("focus.ring-width"), style: "solid", color: t("color.ring") },
      outlineOffset: t("focus.ring-offset"),
    },
    _disabled: { opacity: t("opacity.disabled"), web: { cursor: "not-allowed" } },
    _loading: { web: { cursor: "wait" } },
    "part:icon": {
      display: "inline-flex",
      alignItems: "center",
      justifyContent: "center",
      width: "1.25em",
      height: "1.25em",
    },
    "part:spinner": {
      display: "inline-block",
      width: "1em",
      height: "1em",
      borderRadius: t("radius.full"),
      borderWidth: "2px",
      borderStyle: "solid",
      // The right side is open: that gap is what reads as spinning
      borderTopColor: "currentColor",
      borderRightColor: "transparent",
      borderBottomColor: "currentColor",
      borderLeftColor: "currentColor",
      animation: [{ keyframes: "spin", duration: "700ms", easing: "linear", iterations: "infinite" }],
    },
  },
  variants: {
    variant: {
      primary: tone("primary"),
      secondary: tone("secondary"),
      destructive: tone("destructive"),
      outline: {
        background: "transparent",
        color: t("color.fg"),
        borderColor: t("color.border-strong"),
        _hover: { background: t("color.ghost-hover") },
        _active: { background: t("color.ghost-active") },
      },
      ghost: {
        background: "transparent",
        // Icons follow their context (an alert's status color, a toolbar). No
        // other rule colors the root here, so native text inherits it as is
        web: { color: "inherit" },
        borderColor: "transparent",
        _hover: { background: t("color.ghost-hover") },
        _active: { background: t("color.ghost-active") },
      },
    },
    size: {
      xs: size("xs", "sm", "sm"),
      sm: size("sm", "sm", "md"),
      md: size("md", "md", "md"),
      lg: size("lg", "lg", "lg"),
      xl: size("xl", "xl", "lg"),
    },
  },
  defaultVariants: { variant: "ghost", size: "md" },
});
