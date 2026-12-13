import { defineRecipe, token as t } from "@defied/prism-style-engine";

const box = {
  display: "inline-flex",
  alignItems: "center",
  justifyContent: "center",
  gap: t("space.1"),
  boxSizing: "border-box",
  borderWidth: "1px",
  borderStyle: "solid",
  borderColor: "transparent",
  borderRadius: t("radius.md"),
  background: "transparent",
  color: t("color.fg"),
  fontWeight: t("weight.medium"),
  lineHeight: t("leading.tight"),
  textDecorationLine: "none",
  // A button doesn't inherit the font on the web; native text does. A native
  // label is one line unless its width is constrained
  web: { fontFamily: "inherit", whiteSpace: "nowrap", cursor: "pointer" },
  transition: [{ property: "backgroundColor", duration: t("duration.fast"), easing: t("easing.standard") }],
};

const states = {
  _hoverAny: { background: t("color.ghost-hover") },
  _focusVisible: {
    outline: { width: t("focus.ring-width"), style: "solid", color: t("color.ring") },
    outlineOffset: t("focus.ring-offset"),
  },
  _disabled: { opacity: t("opacity.disabled"), background: "transparent", web: { cursor: "not-allowed" } },
  _ariaDisabled: { opacity: t("opacity.disabled"), background: "transparent", web: { cursor: "not-allowed" } },
};

const control = { ...box, ...states };

const sized = (height: string, pad: string, font: string) => {
  const box = { minHeight: height, minWidth: height, paddingInline: pad, fontSize: font };
  return {
    "slot:link": box,
    "slot:previous": box,
    "slot:next": box,
    "slot:ellipsis": { minWidth: height, fontSize: font },
  };
};

// Portable (ADR-0001 format 2): list markers, the pointer, no-wrap and the
// font reset for buttons live in `web`; the background transition and the
// focus ring are structured values.
export default defineRecipe({
  name: "pagination",
  format: 2,
  base: { fontFamily: t("font.sans"), color: t("color.fg") },
  slots: {
    list: {
      display: "flex",
      flexWrap: "wrap",
      alignItems: "center",
      gap: t("space.1"),
      margin: "0",
      padding: "0",
      web: { listStyle: "none" },
    },
    item: { display: "inline-flex" },
    link: {
      ...box,
      // Only pages carry aria-current, so previous and next have no _current.
      // Hovering the current page shows the hover fill, as on every other
      // control. _current and _hoverAny are equally specific, so CSS lets the
      // later _hoverAny win, but Tailwind emits arbitrary variants such as
      // _current's after hover:, and the current fill would win there: say it
      // explicitly
      _current: {
        borderColor: t("color.border-strong"),
        background: t("color.bg-subtle"),
        _hoverAny: { background: t("color.ghost-hover") },
      },
      ...states,
    },
    previous: control,
    next: control,
    ellipsis: {
      display: "inline-flex",
      alignItems: "center",
      justifyContent: "center",
      color: t("color.muted-fg"),
    },
  },
  variants: {
    size: {
      sm: sized(t("control.sm"), t("space.2"), t("text.xs")),
      md: sized(t("control.md"), t("space.3"), t("text.sm")),
    },
  },
  defaultVariants: { size: "md" },
});
