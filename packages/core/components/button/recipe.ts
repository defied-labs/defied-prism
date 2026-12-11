import { defineRecipe, token as t } from "@defied/prism-style-engine";

const tone = (name: "primary" | "secondary" | "destructive") => ({
  background: t(`color.${name}`),
  color: t(`color.${name}-fg`),
  borderColor: "transparent",
  _hover: { background: t(`color.${name}-hover`) },
  _active: { background: t(`color.${name}-active`) },
});

const size = (
  height: "xs" | "sm" | "md" | "lg" | "xl",
  paddingInline: "2" | "3" | "4" | "5" | "6",
  fontSize: "xs" | "sm" | "md" | "lg",
  radius: "sm" | "md" | "lg",
) => ({
  minHeight: t(`control.${height}`),
  paddingInline: t(`space.${paddingInline}`),
  fontSize: t(`text.${fontSize}`),
  borderRadius: t(`radius.${radius}`),
});

const motion = (property: string) => ({ property, duration: t("duration.fast"), easing: t("easing.standard") });

// Portable (ADR-0001 format 2): pointer and text-selection details live in
// `web`; transitions, the focus ring and the spinner are structured values,
// and the spinner's open side is per-side border colors, so the same data
// drives native.
export default defineRecipe({
  name: "button",
  format: 2,
  base: {
    position: "relative",
    display: "inline-flex",
    alignItems: "center",
    justifyContent: "center",
    gap: t("space.2"),
    borderWidth: "1px",
    borderStyle: "solid",
    fontFamily: t("font.sans"),
    fontWeight: t("weight.medium"),
    lineHeight: t("leading.tight"),
    // A native label is one line unless its width is constrained
    web: { whiteSpace: "nowrap", userSelect: "none", cursor: "pointer" },
    // Button sets no box-shadow, so its transition (format 1) animated nothing
    transition: [motion("backgroundColor"), motion("borderColor"), motion("color")],
    _focusVisible: {
      outline: { width: t("focus.ring-width"), style: "solid", color: t("color.ring") },
      outlineOffset: t("focus.ring-offset"),
    },
    _disabled: {
      opacity: t("opacity.disabled"),
      web: { cursor: "not-allowed" },
    },
    _loading: {
      web: { cursor: "wait" },
    },
    "part:icon": {
      display: "inline-flex",
      flexShrink: "0",
      width: "1em",
      height: "1em",
    },
    "part:spinner": {
      display: "inline-block",
      flexShrink: "0",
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
        color: t("color.fg"),
        borderColor: "transparent",
        _hover: { background: t("color.ghost-hover") },
        _active: { background: t("color.ghost-active") },
      },
      link: {
        background: "transparent",
        color: t("color.link"),
        borderColor: "transparent",
        textDecorationLine: "underline",
        web: { textUnderlineOffset: "0.25em" },
        _hover: { color: t("color.link-hover") },
      },
    },
    size: {
      xs: size("xs", "2", "xs", "sm"),
      sm: size("sm", "3", "sm", "md"),
      md: size("md", "4", "sm", "md"),
      lg: size("lg", "5", "md", "lg"),
      xl: size("xl", "6", "lg", "lg"),
    },
    fullWidth: {
      true: { width: "100%" },
    },
  },
  defaultVariants: { variant: "primary", size: "md" },
});
