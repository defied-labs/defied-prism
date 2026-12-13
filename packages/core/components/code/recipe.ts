import { defineRecipe, token as t } from "@defied/prism-style-engine";

// Portable (ADR-0001 format 2): wrapping and line-height inheritance live in
// `web`. Native text inherits its parent's line height by default (no rule
// sets one on Code), and RN Text keeps spaces and wraps on its own.
export default defineRecipe({
  name: "code",
  format: 2,
  base: {
    fontFamily: t("font.mono"),
    fontSize: "0.85em",
    fontWeight: t("weight.medium"),
    color: t("color.fg"),
    // A soft pill that reads in running text without shouting
    background: t("color.muted"),
    borderWidth: "1px",
    borderStyle: "solid",
    borderColor: t("color.border"),
    borderRadius: t("radius.md"),
    paddingBlock: "0.1em",
    paddingInline: "0.4em",
    web: {
      lineHeight: "inherit",
      whiteSpace: "break-spaces",
      overflowWrap: "anywhere",
      boxDecorationBreak: "clone",
    },
  },
});
