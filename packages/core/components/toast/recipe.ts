import { defineRecipe, token as t } from "@defied/prism-style-engine";

type Status = "neutral" | "info" | "success" | "warning" | "danger";

const status = (s: Status) => ({
  "slot:toast": {
    background: t(`color.${s}-bg`),
    color: t(`color.${s}-fg`),
    borderColor: t(`color.${s}-border`),
  },
});

const edge = t("space.4");
/** An item's slide offset: wholly past the left or the right screen edge */
const toLeft = "calc(-100% - 1rem)";
const toRight = "calc(100% + 1rem)";
/**
 * Pinned to the top-end corner, where it sat as the row's last item, so a long
 * action label can't push it out of the toast. Set from the position variant:
 * a variant rule outweighs IconButton's own `position: relative` whichever
 * stylesheet loads last (and Tailwind emits variant classes after plain ones).
 */
const closeButton = {
  position: "absolute",
  top: t("space.3"),
  insetInlineEnd: t("space.4"),
};

/**
 * A label longer than the row wraps onto more lines instead of being cut off
 * (Button is nowrap and centered: a clip would lose both ends); a word wider
 * than the button on its own (large text on a narrow screen) breaks as a last
 * resort. From the position variant for the same reason as closeButton.
 */
const actionButton = { whiteSpace: "normal", overflowWrap: "anywhere" };

const position = (block: "top" | "bottom", inline: "start" | "center" | "end") => ({
  top: block === "top" ? edge : "auto",
  bottom: block === "bottom" ? edge : "auto",
  // Center is physical, as its translate is: a logical 50% inset becomes
  // right: 50% on right-to-left pages, and the translate then moves it off screen
  ...(inline === "center"
    ? { left: "50%", right: "auto" }
    : { insetInlineStart: inline === "end" ? "auto" : edge, insetInlineEnd: inline === "end" ? edge : "auto" }),
  transform: inline === "center" ? "translateX(-50%)" : "none",
  // Newest toast sits nearest the screen edge
  flexDirection: block === "top" ? "column-reverse" : "column",
  // Toasts slide in from, and back out to, the edge the toaster sits on
  "slot:item": {
    "--prism-slide-x": inline === "start" ? toLeft : inline === "end" ? toRight : "0",
    "--prism-slide-y": inline !== "center" ? "0" : block === "top" ? "calc(-100% - 1rem)" : "calc(100% + 1rem)",
    // The slide is a physical translate: start and end swap sides on right-to-left pages
    ...(inline !== "center" && { _rtl: { "--prism-slide-x": inline === "start" ? toRight : toLeft } }),
  },
  "slot:close": closeButton,
  "slot:action": actionButton,
});

/** A focus ring's width and offset: what a scroller must leave around a button */
const ringRoom = `calc(${t("focus.ring-width")} + ${t("focus.ring-offset")})`;

const focusRing = {
  outline: `${t("focus.ring-width")} solid ${t("color.ring")}`,
  outlineOffset: t("focus.ring-offset"),
};

export default defineRecipe({
  name: "toast",
  base: {
    position: "fixed",
    zIndex: t("z.toast"),
    display: "flex",
    gap: t("space.2"),
    width: "max-content",
    // Of the viewport less a classic scrollbar (100vw includes it): a fixed box's 100%
    maxWidth: "calc(100% - 2rem)",
    margin: "0",
    padding: "0",
    pointerEvents: "none",
    fontFamily: t("font.sans"),
  },
  slots: {
    // Wraps each toast; collapses its row on exit so the others glide into place
    item: {
      display: "grid",
      // Without it the implicit column grows to the toast's 22rem, and the
      // toast's max-width: 100% no longer follows the viewport-capped root
      gridTemplateColumns: "minmax(0, 1fr)",
      gridTemplateRows: "1fr",
      animation: `prism-slide-in ${t("duration.normal")} ${t("easing.emphasized")}`,
      transition: [
        `grid-template-rows ${t("duration.normal")} ${t("easing.exit")}`,
        `margin ${t("duration.normal")} ${t("easing.exit")}`,
      ].join(", "),
      _closed: {
        gridTemplateRows: "0fr",
        // Swallow the region's gap too
        marginBlockStart: `calc(-1 * ${t("space.2")})`,
        "--prism-toast-events": "none",
        animation: [
          `prism-slide-out ${t("duration.normal")} ${t("easing.exit")} forwards`,
          `prism-fade-out ${t("duration.normal")} ${t("easing.exit")} forwards`,
        ].join(", "),
      },
    },
    toast: {
      position: "relative",
      overflow: "hidden",
      minHeight: "0",
      // 22rem and max-width: 100% include padding and border with or without a page reset
      boxSizing: "border-box",
      width: "22rem",
      maxWidth: "100%",
      paddingBlock: t("space.3"),
      paddingInlineStart: t("space.4"),
      // Room for the close button, which sits in this padding's corner
      paddingInlineEnd: `calc(${[t("space.4"), t("control.sm"), t("space.3")].join(" + ")})`,
      borderWidth: "1px",
      borderStyle: "solid",
      borderRadius: t("radius.lg"),
      boxShadow: t("shadow.lg"),
      fontSize: t("text.sm"),
      lineHeight: t("leading.normal"),
      pointerEvents: "var(--prism-toast-events, auto)",
      animation: `prism-scale-in ${t("duration.normal")} ${t("easing.emphasized")}`,
      _focusVisible: focusRing,
    },
    // Text and action. Scrolls when the toast would be taller than the screen (a
    // fixed toaster can't scroll); the close button and progress bar sit outside it
    body: {
      display: "flex",
      // The action drops below the text when the text would get under 8rem
      flexWrap: "wrap",
      alignItems: "flex-start",
      gap: t("space.3"),
      boxSizing: "border-box",
      // The screen less the toaster's edges, the toast's padding and its border
      maxHeight: `calc(${["100dvh", "2rem", t("space.3"), t("space.3"), "2px"].join(" - ")})`,
      overflowX: "hidden",
      overflowY: "auto",
      // Room for the action's focus ring inside the scroller, cancelled outside
      padding: ringRoom,
      margin: `calc(-1 * ${ringRoom})`,
    },
    content: {
      display: "flex",
      flexDirection: "column",
      gap: t("space.1"),
      flexGrow: "1",
      flexBasis: "8rem",
      minWidth: "0",
      // A URL or an ID breaks rather than run under the buttons
      overflowWrap: "anywhere",
      // As tall as the close button, so a one-line toast doesn't clip it
      minHeight: t("control.sm"),
    },
    title: {
      fontWeight: t("weight.semibold"),
      lineHeight: t("leading.tight"),
    },
    description: {
      color: "inherit",
    },
    // Empties over the toast's duration (set inline); pauses with its timer
    progress: {
      position: "absolute",
      insetInlineStart: "0",
      insetInlineEnd: "0",
      bottom: "0",
      height: "2px",
      background: "currentColor",
      opacity: "0.4",
      transformOrigin: "left",
      animationName: "prism-countdown",
      animationTimingFunction: "linear",
      animationFillMode: "forwards",
    },
    // Action and close are Prism Button / IconButton; the slots only lay them out
    // Never wider than a row; its label wraps there (actionButton)
    action: {
      flexShrink: "0",
      maxWidth: "100%",
    },
    // Placed by each position (closeButton), outweighing IconButton's own position
    close: {},
  },
  variants: {
    position: {
      "top-start": position("top", "start"),
      "top-center": position("top", "center"),
      "top-end": position("top", "end"),
      "bottom-start": position("bottom", "start"),
      "bottom-center": position("bottom", "center"),
      "bottom-end": position("bottom", "end"),
    },
    status: {
      neutral: status("neutral"),
      info: status("info"),
      success: status("success"),
      warning: status("warning"),
      danger: status("danger"),
    },
  },
  defaultVariants: { position: "bottom-end", status: "neutral" },
});
