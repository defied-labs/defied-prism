import { defineRecipe, token as t } from "@defied/prism-style-engine";

const width = "var(--prism-sidebar-width, 16rem)";
const railWidth = "var(--prism-sidebar-rail-width, 3.5rem)";
// Labels, badges, group labels and chevrons fade out in the rail (they stay in the accessibility tree)
const fade = "var(--prism-sidebar-fade, 1)";

// Annotated: several token references in one template outgrow TypeScript's union limit
const resize: string = `${t("duration.normal")} ${t("easing.emphasized")}`;
const fast: string = `${t("duration.fast")} ${t("easing.standard")}`;
const exit: string = `${t("duration.normal")} ${t("easing.exit")}`;

// Inset, so the scroll area's overflow can't clip it
const focusRing = {
  outline: `${t("focus.ring-width")} solid ${t("color.ring")}`,
  outlineOffset: `calc(-1 * ${t("focus.ring-width")})`,
};

const fades = { opacity: fade, transition: `opacity ${fast}` };

const parts = {
  "part:icon": {
    display: "inline-flex",
    alignItems: "center",
    justifyContent: "center",
    flexShrink: "0",
    width: "1rem",
    height: "1rem",
  },
  "part:label": {
    flexGrow: "1",
    flexBasis: "auto",
    minWidth: "0",
    overflow: "hidden",
    textOverflow: "ellipsis",
    ...fades,
  },
};

// Links and submenu triggers look the same
const entry = {
  boxSizing: "border-box",
  display: "flex",
  alignItems: "center",
  gap: t("space.2"),
  flexGrow: "1",
  flexBasis: "auto",
  minWidth: "0",
  minHeight: t("control.sm"),
  paddingInline: t("space.3"),
  paddingBlock: t("space.1"),
  borderRadius: t("radius.md"),
  color: t("color.fg"),
  fontFamily: "inherit",
  fontSize: t("text.sm"),
  lineHeight: t("leading.snug"),
  textAlign: "start",
  textDecorationLine: "none",
  whiteSpace: "nowrap",
  overflow: "hidden",
  cursor: "pointer",
  transition: `background-color ${fast}, color ${fast}`,
  _hoverAny: { background: t("color.ghost-hover") },
  _focusVisible: focusRing,
  ...parts,
};

// Header, content and footer keep their width while an offcanvas sidebar slides shut.
// Capped at the mobile panel's width: specificity alone can't reset it there in every CSS target
const inner = { minWidth: "min(var(--prism-sidebar-inner-min, 0px), calc(85vw - 1px))" };

export default defineRecipe({
  name: "sidebar",
  // The sidebar itself. Desktop expanded is the base; `_collapsed` (desktop) and
  // `_open` / `_closed` (the mobile panel) override it
  base: {
    boxSizing: "border-box",
    position: "sticky",
    top: "0",
    alignSelf: "flex-start",
    display: "flex",
    flexDirection: "column",
    flexShrink: "0",
    width,
    height: "100dvh",
    // Rail tooltips overflow into the page: above its content, below overlays
    zIndex: t("z.sticky"),
    overflow: "hidden",
    borderStyle: "solid",
    borderColor: t("color.border"),
    background: t("color.bg-subtle"),
    color: t("color.fg"),
    fontFamily: t("font.sans"),
    lineHeight: t("leading.normal"),
    visibility: "visible",
    transform: "none",
    transition: `width ${resize}, transform ${resize}, visibility 0s linear var(--prism-sidebar-hide-delay, 0s)`,
    _open: {
      position: "fixed",
      inset: "var(--prism-sidebar-inset)",
      // Undo the sticky column's flex-start: it shrinks a fixed box to its content
      alignSelf: "stretch",
      zIndex: t("z.modal"),
      width: `min(${width}, 85vw)`,
      height: "auto",
      transform: "none",
      visibility: "visible",
      boxShadow: t("shadow.lg"),
    },
    // Slides off its edge, then hides so nothing inside is reachable
    _closed: {
      position: "fixed",
      inset: "var(--prism-sidebar-inset)",
      alignSelf: "stretch",
      zIndex: t("z.modal"),
      width: `min(${width}, 85vw)`,
      height: "auto",
      transform: "translateX(var(--prism-sidebar-offscreen))",
      visibility: "hidden",
      "--prism-sidebar-hide-delay": t("duration.normal"),
    },
  },
  slots: {
    layout: {
      boxSizing: "border-box",
      display: "flex",
      width: "100%",
      minHeight: "100dvh",
      background: t("color.bg"),
      color: t("color.fg"),
    },
    inset: {
      display: "flex",
      flexDirection: "column",
      flexGrow: "1",
      flexBasis: "auto",
      minWidth: "0",
    },
    // Mobile only: dims the page behind the open panel
    overlay: {
      position: "fixed",
      inset: "0",
      zIndex: t("z.overlay"),
      background: t("color.overlay"),
      opacity: "0",
      visibility: "hidden",
      transition: `opacity ${resize}, visibility 0s linear ${t("duration.normal")}`,
      _open: { opacity: "1", visibility: "visible", transition: `opacity ${resize}` },
    },
    header: {
      display: "flex",
      flexDirection: "column",
      gap: t("space.2"),
      flexShrink: "0",
      padding: t("space.2"),
      ...inner,
    },
    // The navigation landmark and scroll area. The rail lets it overflow, so tooltips aren't clipped
    content: {
      display: "flex",
      flexDirection: "column",
      gap: t("space.4"),
      flexGrow: "1",
      flexBasis: "auto",
      minHeight: "0",
      padding: t("space.2"),
      overflow: "var(--prism-sidebar-overflow, hidden auto)",
      ...inner,
    },
    footer: {
      display: "flex",
      flexDirection: "column",
      gap: t("space.2"),
      flexShrink: "0",
      padding: t("space.2"),
      ...inner,
    },
    group: {
      display: "flex",
      flexDirection: "column",
      gap: t("space.1"),
    },
    groupLabel: {
      paddingInline: t("space.3"),
      paddingBlock: t("space.1"),
      color: t("color.muted-fg"),
      fontSize: t("text.xs"),
      fontWeight: t("weight.medium"),
      lineHeight: t("leading.normal"),
      whiteSpace: "nowrap",
      overflow: "hidden",
      ...fades,
    },
    menu: {
      display: "flex",
      flexDirection: "column",
      gap: t("space.0-5"),
      minWidth: "0",
      margin: "0",
      padding: "0",
      listStyle: "none",
    },
    // A column, so a link (or the tooltip wrapping it in the rail) spans the full width
    item: {
      display: "flex",
      flexDirection: "column",
      minWidth: "0",
    },
    link: {
      ...entry,
      _current: {
        background: t("color.primary-subtle"),
        color: t("color.primary-subtle-fg"),
        fontWeight: t("weight.medium"),
      },
      "part:badge": {
        flexShrink: "0",
        marginInlineStart: "auto",
        paddingInline: t("space.1-5"),
        borderRadius: t("radius.full"),
        background: t("color.muted"),
        color: t("color.muted-fg"),
        fontSize: t("text.xs"),
        fontWeight: t("weight.medium"),
        lineHeight: t("leading.normal"),
        ...fades,
      },
    },
    submenuTrigger: {
      ...entry,
      width: "100%",
      borderWidth: "0",
      background: "transparent",
      _expanded: { "--prism-sidebar-chevron": "90deg" },
      "part:chevron": {
        display: "inline-flex",
        flexShrink: "0",
        marginInlineStart: "auto",
        rotate: "var(--prism-sidebar-chevron, 0deg)",
        opacity: fade,
        transition: `rotate ${fast}, opacity ${fast}`,
      },
    },
    submenuContent: {
      display: "flex",
      flexDirection: "column",
      gap: t("space.0-5"),
      marginBlock: "0",
      marginInlineStart: t("space.5"),
      marginInlineEnd: "0",
      paddingBlock: t("space.0-5"),
      paddingInlineStart: t("space.2"),
      paddingInlineEnd: "0",
      borderWidth: "0",
      borderInlineStartWidth: "1px",
      borderStyle: "solid",
      borderColor: t("color.border"),
      listStyle: "none",
      // Grows open and shrinks shut, pushing the entries below along. No
      // data-state until the submenu first toggles, so it doesn't animate on load.
      _open: { animation: `prism-expand ${resize}, prism-fade-in ${resize}` },
      _closed: {
        pointerEvents: "none",
        animation: `prism-collapse ${exit} forwards, prism-fade-out ${exit} forwards`,
      },
    },
    trigger: {
      flexShrink: "0",
    },
  },
  variants: {
    side: {
      left: {
        order: "0",
        borderWidth: "0 1px 0 0",
        "--prism-sidebar-inset": "0 auto 0 0",
        "--prism-sidebar-offscreen": "-100%",
      },
      // Sits after the inset content, whatever the markup order
      right: {
        order: "1",
        borderWidth: "0 0 0 1px",
        "--prism-sidebar-inset": "0 0 0 auto",
        "--prism-sidebar-offscreen": "100%",
      },
    },
    collapsible: {
      // Icons only; tooltips name each link
      rail: {
        _collapsed: {
          width: railWidth,
          overflow: "visible",
          "--prism-sidebar-fade": "0",
          "--prism-sidebar-overflow": "visible",
        },
      },
      // Slides fully away; content keeps its width instead of reflowing
      offcanvas: {
        "--prism-sidebar-inner-min": `calc(${width} - 1px)`,
        _collapsed: {
          width: "0",
          borderColor: "transparent",
          visibility: "hidden",
          "--prism-sidebar-hide-delay": t("duration.normal"),
        },
      },
      // Always expanded on desktop
      none: {
        _collapsed: { width },
      },
    },
  },
  defaultVariants: { side: "left", collapsible: "rail" },
});
