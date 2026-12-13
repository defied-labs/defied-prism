import { defineRecipe, token as t } from "@defied/prism-style-engine";

const focusRing = {
  outline: { width: t("focus.ring-width"), style: "solid", color: t("color.ring") },
  outlineOffset: t("focus.ring-offset"),
} as const;

// Portable (ADR-0001 format 2): list markers, the pointer and the resets that
// undo the browser's link and button text (color and font: inherit) live in
// `web`, since native text inherits by default; the color transition and the
// focus ring are structured values.
export default defineRecipe({
  name: "breadcrumb",
  format: 2,
  base: {
    fontFamily: t("font.sans"),
    color: t("color.muted-fg"),
    lineHeight: t("leading.normal"),
  },
  slots: {
    list: {
      display: "flex",
      flexWrap: "wrap",
      alignItems: "center",
      margin: "0",
      padding: "0",
      web: { listStyle: "none" },
    },
    item: {
      display: "inline-flex",
      alignItems: "center",
    },
    link: {
      textDecorationLine: "none",
      borderRadius: t("radius.sm"),
      // No rule sets the link's color below hover: native inherits the item's
      web: { color: "inherit" },
      transition: [{ property: "color", duration: t("duration.fast"), easing: t("easing.standard") }],
      _hoverAny: { color: t("color.fg"), textDecorationLine: "underline" },
      _focusVisible: focusRing,
    },
    page: {
      color: t("color.fg"),
      fontWeight: t("weight.medium"),
    },
    separator: {
      display: "inline-flex",
      alignItems: "center",
      color: t("color.muted-fg"),
    },
    ellipsis: {
      display: "inline-flex",
      alignItems: "center",
      justifyContent: "center",
      paddingInline: t("space.1"),
      borderWidth: "0",
      borderRadius: t("radius.sm"),
      background: "transparent",
      // Undo the browser's button text; nothing below hover sets either on native
      web: { color: "inherit", font: "inherit", cursor: "pointer" },
      _hover: { color: t("color.fg") },
      _focusVisible: focusRing,
    },
  },
  variants: {
    size: {
      sm: { fontSize: t("text.xs"), "slot:list": { gap: t("space.1") } },
      md: { fontSize: t("text.sm"), "slot:list": { gap: t("space.1-5") } },
    },
  },
  defaultVariants: { size: "md" },
});
