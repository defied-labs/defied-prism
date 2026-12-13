import { defineRecipe, token as t } from "@defied/prism-style-engine";

const size = (box: "sm" | "md" | "lg" | "xl" | "xs", text: "xs" | "sm" | "md" | "lg") => ({
  width: t(`control.${box}`),
  height: t(`control.${box}`),
  fontSize: t(`text.${text}`),
});

// Portable (ADR-0001 format 2): vertical alignment, text selection and the
// image's object-fit live in `web` (React Native's Image already covers its
// box: resizeMode defaults to "cover"); the fade-in is a structured animation.
export default defineRecipe({
  name: "avatar",
  format: 2,
  base: {
    position: "relative",
    display: "inline-flex",
    alignItems: "center",
    justifyContent: "center",
    flexShrink: "0",
    overflow: "hidden",
    background: t("color.muted"),
    color: t("color.muted-fg"),
    fontFamily: t("font.sans"),
    fontWeight: t("weight.medium"),
    lineHeight: "1",
    web: { verticalAlign: "middle", userSelect: "none" },
  },
  slots: {
    // No display here: the image uses the `hidden` attribute until loaded.
    image: {
      width: "100%",
      height: "100%",
      web: { objectFit: "cover" },
      // data-state="open" only when the image arrives after a visible load,
      // so cached images (and remounted lists) don't fade every time
      _open: { animation: [{ keyframes: "fade-in", duration: t("duration.normal"), easing: t("easing.standard") }] },
    },
    fallback: {
      textTransform: "uppercase",
    },
  },
  variants: {
    size: {
      sm: size("xs", "xs"),
      md: size("md", "sm"),
      lg: size("lg", "md"),
      xl: size("xl", "lg"),
    },
    shape: {
      circle: { borderRadius: t("radius.full") },
      square: { borderRadius: t("radius.md") },
    },
  },
  defaultVariants: { size: "md", shape: "circle" },
});
