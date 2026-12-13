import { defineRecipe, token as t } from "@defied/prism-style-engine";

// Portable (ADR-0001 format 2): the transition and the focus ring are
// structured values; the not-allowed cursor and the resize handle live in `web`.
export default defineRecipe({
  name: "textarea",
  format: 2,
  base: {
    display: "block",
    boxSizing: "border-box",
    minWidth: "0",
    color: t("color.fg"),
    fontFamily: t("font.sans"),
    // Vanilla CSS gives a form control the UA's weight; Tailwind (preflight) and
    // native inherit the parent's. Set, all three agree
    fontWeight: t("weight.regular"),
    lineHeight: t("leading.normal"),
    borderWidth: "1px",
    borderStyle: "solid",
    borderColor: t("color.border-strong"),
    transition: [{ property: "borderColor", duration: t("duration.fast"), easing: t("easing.standard") }],
    _placeholder: { color: t("color.muted-fg") },
    _hover: { borderColor: t("color.fg") },
    _focusVisible: {
      outline: { width: t("focus.ring-width"), style: "solid", color: t("color.ring") },
      outlineOffset: "0",
    },
    _invalid: { borderColor: t("color.danger-solid") },
    _disabled: { opacity: t("opacity.disabled"), web: { cursor: "not-allowed" } },
  },
  variants: {
    variant: {
      outlined: { background: t("color.bg") },
      filled: { background: t("color.muted") },
    },
    size: {
      sm: {
        minHeight: "4rem",
        paddingInline: t("space.2"),
        paddingBlock: t("space.1"),
        fontSize: t("text.sm"),
        borderRadius: t("radius.md"),
      },
      md: {
        minHeight: "5rem",
        paddingInline: t("space.3"),
        paddingBlock: t("space.2"),
        fontSize: t("text.sm"),
        borderRadius: t("radius.md"),
      },
      lg: {
        minHeight: "6rem",
        paddingInline: t("space.4"),
        paddingBlock: t("space.3"),
        fontSize: t("text.md"),
        borderRadius: t("radius.lg"),
      },
    },
    resize: {
      none: { web: { resize: "none" } },
      vertical: { web: { resize: "vertical" } },
      both: { web: { resize: "both" } },
    },
    fullWidth: {
      true: { width: "100%" },
    },
  },
  defaultVariants: { variant: "outlined", size: "md", resize: "vertical" },
});
