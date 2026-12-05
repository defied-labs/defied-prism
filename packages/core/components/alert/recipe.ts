import { defineRecipe, token as t } from "@defied/prism-style-engine";

type Status = "neutral" | "info" | "success" | "warning" | "danger";

// Annotated: several token references in one template outgrow TypeScript's union limit
const enter: string = `prism-expand ${t("duration.normal")} ${t("easing.emphasized")}, prism-fade-in ${t("duration.normal")} ${t("easing.standard")}`;
const exit: string = `prism-collapse ${t("duration.normal")} ${t("easing.exit")} forwards, prism-fade-out ${t("duration.fast")} ${t("easing.exit")} forwards`;

const status = (s: Status) => ({
  background: t(`color.${s}-bg`),
  color: t(`color.${s}-fg`),
  borderColor: t(`color.${s}-border`),
});

export default defineRecipe({
  name: "alert",
  base: {
    display: "flex",
    alignItems: "flex-start",
    gap: t("space.3"),
    paddingBlock: t("space.3"),
    paddingInline: t("space.4"),
    borderWidth: "1px",
    borderStyle: "solid",
    borderRadius: t("radius.lg"),
    fontFamily: t("font.sans"),
    fontSize: t("text.sm"),
    lineHeight: t("leading.normal"),
    // `open` toggling grows/shrinks the alert so the content below moves with it.
    // No data-state until `open` first changes, so alerts don't animate on load.
    _open: { animation: enter },
    _closed: { pointerEvents: "none", animation: exit },
  },
  slots: {
    icon: {
      display: "inline-flex",
      flexShrink: "0",
      width: "1.25em",
      height: "1.25em",
      marginTop: "0.125em",
    },
    content: {
      display: "flex",
      flexDirection: "column",
      gap: t("space.1"),
      flexGrow: "1",
      minWidth: "0",
    },
    title: {
      fontWeight: t("weight.semibold"),
      lineHeight: t("leading.tight"),
    },
    description: {
      color: "inherit",
    },
    action: {
      display: "flex",
      alignItems: "center",
      gap: t("space.2"),
      flexShrink: "0",
    },
    // Styled by IconButton; the slot only keeps it from shrinking
    close: {
      flexShrink: "0",
    },
  },
  variants: {
    status: {
      neutral: status("neutral"),
      info: status("info"),
      success: status("success"),
      warning: status("warning"),
      danger: status("danger"),
    },
  },
  defaultVariants: { status: "neutral" },
});
