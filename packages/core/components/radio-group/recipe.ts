import { defineRecipe, token as t } from "@defied/prism-style-engine";

const motion = (property: string) => ({ property, duration: t("duration.normal"), easing: t("easing.standard") });

// Portable (ADR-0001 format 2): the native-radio reset and the pointer live in
// `web`; the radio's transitions, its focus ring and the indicator's fade-in
// are structured values.
export default defineRecipe({
  name: "radio-group",
  format: 2,
  base: {
    display: "flex",
    gap: t("space.3"),
    fontFamily: t("font.sans"),
  },
  slots: {
    item: {
      display: "inline-flex",
      alignItems: "center",
      gap: t("space.2"),
      color: t("color.fg"),
      lineHeight: t("leading.tight"),
    },
    control: {
      position: "relative",
      display: "inline-flex",
      flexShrink: "0",
      // Rendered only on the checked radio: the inner dot, fading in with the
      // radio's primary fill. No transform, so nothing can shift it off center;
      // sized as 50% of the ring so its offsets land on whole pixels (5px at
      // md, 4px at sm). The control has no size of its own: the radio inside
      // lays it out, so the dot follows a radio resized through className
      "part:indicator": {
        position: "absolute",
        inset: "0",
        margin: "auto",
        width: "50%",
        height: "50%",
        borderRadius: t("radius.full"),
        background: t("color.primary-fg"),
        pointerEvents: "none",
        animation: [{ keyframes: "fade-in", duration: t("duration.normal"), easing: t("easing.standard") }],
      },
    },
    radio: {
      boxSizing: "border-box",
      display: "block",
      margin: "0",
      borderWidth: "1px",
      borderStyle: "solid",
      borderColor: t("color.border-strong"),
      borderRadius: t("radius.full"),
      background: t("color.bg"),
      web: { appearance: "none", cursor: "pointer" },
      transition: [motion("borderColor"), motion("backgroundColor")],
      _hover: { borderColor: t("color.fg") },
      _checked: {
        borderColor: t("color.primary"),
        background: t("color.primary"),
        // Checked and invalid both set the border. Their selectors are equally
        // specific: CSS lets the later _invalid win (the danger border), but
        // Tailwind emits arbitrary variants such as _checked's after
        // aria-invalid:, so the primary border would win there: say it
        // explicitly
        _invalid: { borderColor: t("color.danger-solid") },
      },
      _focusVisible: {
        outline: { width: t("focus.ring-width"), style: "solid", color: t("color.ring") },
        outlineOffset: t("focus.ring-offset"),
      },
      _invalid: { borderColor: t("color.danger-solid") },
      _disabled: { opacity: t("opacity.disabled"), web: { cursor: "not-allowed" } },
    },
  },
  variants: {
    orientation: {
      horizontal: { flexDirection: "row", flexWrap: "wrap" },
      vertical: { flexDirection: "column", flexWrap: "nowrap" },
    },
    size: {
      sm: {
        "slot:item": { fontSize: t("text.sm") },
        "slot:control": { fontSize: t("text.sm") },
        "slot:radio": { width: "1rem", height: "1rem" },
      },
      md: {
        "slot:item": { fontSize: t("text.md") },
        "slot:control": { fontSize: t("text.md") },
        "slot:radio": { width: "1.25rem", height: "1.25rem" },
      },
    },
  },
  defaultVariants: { orientation: "vertical", size: "md" },
});
