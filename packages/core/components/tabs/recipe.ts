import { defineRecipe, token as t } from "@defied/prism-style-engine";

/** Focus ring extent: how far a panel or the sliding clip may paint outside. */
const ring = `calc(${t("focus.ring-width")} + ${t("focus.ring-offset")})`;

export default defineRecipe({
  name: "tabs",
  base: {
    // A grid, so every panel can share one cell: the panel region takes the
    // size of the largest panel and switching tabs never shifts the layout
    display: "grid",
    gap: t("space.3"),
    fontFamily: t("font.sans"),
    "--prism-tabs-ring": ring,
    // Panels are translated only while they slide (data-sliding, ~one slow
    // duration). A translated box counts as scrollable overflow, so the root
    // clips during the slide and nowhere else: at rest nothing sticks out, and
    // nothing (tab lists, tooltips, menus) is clipped. Both axes, so the clip
    // margin applies and focus rings stay visible.
    _sliding: {
      overflowX: "clip",
      overflowY: "clip",
      overflowClipMargin: "var(--prism-tabs-ring)",
    },
  },
  slots: {
    list: {
      gridArea: "1 / 1",
      position: "relative",
      isolation: "isolate",
      display: "flex",
      gap: t("space.1"),
    },
    // Thumbs sized and moved inline to a tab's box (behind the tabs). The
    // indicator marks the selected tab; the highlight follows the pointer.
    indicator: {
      position: "absolute",
      top: "0",
      left: "0",
      zIndex: "-1",
      pointerEvents: "none",
      transition: [
        `transform ${t("duration.normal")} ${t("easing.standard")}`,
        `width ${t("duration.normal")} ${t("easing.standard")}`,
        `height ${t("duration.normal")} ${t("easing.standard")}`,
      ].join(", "),
    },
    highlight: {
      position: "absolute",
      top: "0",
      left: "0",
      zIndex: "-1",
      pointerEvents: "none",
      background: t("color.muted"),
      opacity: "0.6",
      transition: [
        `transform ${t("duration.normal")} ${t("easing.standard")}`,
        `width ${t("duration.normal")} ${t("easing.standard")}`,
        `height ${t("duration.normal")} ${t("easing.standard")}`,
        `opacity ${t("duration.fast")} ${t("easing.standard")}`,
      ].join(", "),
      _closed: { opacity: "0" },
    },
    trigger: {
      display: "inline-flex",
      alignItems: "center",
      justifyContent: "center",
      gap: t("space.2"),
      borderWidth: "0",
      background: "transparent",
      color: t("color.muted-fg"),
      fontFamily: "inherit",
      fontWeight: t("weight.medium"),
      lineHeight: t("leading.tight"),
      whiteSpace: "nowrap",
      cursor: "pointer",
      transition: [
        `color ${t("duration.fast")} ${t("easing.standard")}`,
        `background-color ${t("duration.fast")} ${t("easing.standard")}`,
        `box-shadow ${t("duration.fast")} ${t("easing.standard")}`,
      ].join(", "),
      _hover: { color: t("color.fg") },
      _selected: { color: t("color.fg") },
      _focusVisible: {
        outline: `${t("focus.ring-width")} solid ${t("color.ring")}`,
        outlineOffset: t("focus.ring-offset"),
      },
      _disabled: {
        opacity: t("opacity.disabled"),
        cursor: "not-allowed",
      },
    },
    // Inactive panels rest untranslated in the shared cell (hidden and inert).
    // On a change the new panel slides in and the old one out
    // (data-motion="enter"/"exit", --prism-swap-x set inline to the side);
    // the clip moves against the slide, so a panel never paints outside its
    // cell. Duration tokens collapse to 0ms under reduced motion.
    panel: {
      minWidth: "0",
      // Re-declared here so ring tokens overridden on a panel reach its clip
      "--prism-tabs-ring": ring,
      "--prism-swap-outset": "var(--prism-tabs-ring)",
      // Outset by the focus ring so the selected panel's ring isn't clipped
      clipPath: "inset(calc(var(--prism-tabs-ring) * -1))",
      _entering: { animation: `prism-swap-in ${t("duration.slow")} ${t("easing.standard")}` },
      _exiting: { animation: `prism-swap-out ${t("duration.slow")} ${t("easing.standard")}` },
      borderRadius: t("radius.sm"),
      _focusVisible: {
        outline: `${t("focus.ring-width")} solid ${t("color.ring")}`,
        outlineOffset: t("focus.ring-offset"),
      },
    },
  },
  variants: {
    orientation: {
      // The line indicator sits under horizontal tabs and beside vertical ones
      horizontal: {
        gridTemplateColumns: "minmax(0, 1fr)",
        gridTemplateRows: "auto 1fr",
        "slot:list": { flexDirection: "row" },
        "slot:panel": { gridArea: "2 / 1" },
        "slot:trigger": { "--prism-tabs-indicator": "inset 0 -2px 0 0" },
        "slot:indicator": { "--prism-tabs-indicator": "inset 0 -2px 0 0" },
      },
      vertical: {
        gridTemplateColumns: "auto minmax(0, 1fr)",
        gridTemplateRows: "minmax(0, 1fr)",
        "slot:list": { flexDirection: "column" },
        "slot:panel": { gridArea: "1 / 2" },
        "slot:trigger": { "--prism-tabs-indicator": "inset 2px 0 0 0" },
        "slot:indicator": { "--prism-tabs-indicator": "inset 2px 0 0 0" },
      },
    },
    variant: {
      line: {
        "slot:list": { boxShadow: `inset 0 -1px 0 0 ${t("color.border")}` },
        // Until the indicator is measured the selected tab draws its own line;
        // the list then sets --prism-tabs-selected to transparent
        "slot:trigger": {
          borderRadius: "0",
          _selected: { boxShadow: `var(--prism-tabs-indicator) var(--prism-tabs-selected, ${t("color.primary")})` },
        },
        "slot:indicator": {
          borderRadius: "0",
          background: "transparent",
          boxShadow: `var(--prism-tabs-indicator) ${t("color.primary")}`,
        },
        "slot:highlight": { borderRadius: t("radius.sm") },
      },
      pills: {
        "slot:list": { boxShadow: "none" },
        "slot:trigger": {
          borderRadius: t("radius.md"),
          _selected: { background: `var(--prism-tabs-selected, ${t("color.muted")})` },
        },
        "slot:indicator": {
          borderRadius: t("radius.md"),
          background: t("color.muted"),
          boxShadow: "none",
        },
        "slot:highlight": { borderRadius: t("radius.md") },
      },
    },
    size: {
      sm: {
        "slot:trigger": {
          minHeight: t("control.sm"),
          paddingInline: t("space.3"),
          fontSize: t("text.sm"),
        },
      },
      md: {
        "slot:trigger": {
          minHeight: t("control.md"),
          paddingInline: t("space.4"),
          fontSize: t("text.sm"),
        },
      },
    },
  },
  defaultVariants: { orientation: "horizontal", variant: "line", size: "md" },
});
