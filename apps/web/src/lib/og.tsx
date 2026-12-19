import { ImageResponse } from "next/og";

import { BRAND_HEX, SITE_HOST } from "@/lib/site";

export const OG_SIZE = { width: 1200, height: 630 };

// Flex layout (not absolute positions) so a long title pushes the
// description down instead of drawing over it; sizes step down with length.
export function renderOgImage({ title, description }: { title: string; description?: string }) {
  const titleSize = title.length > 48 ? 60 : 72;
  return new ImageResponse(
    <div
      style={{
        width: "100%",
        height: "100%",
        display: "flex",
        flexDirection: "column",
        justifyContent: "space-between",
        padding: "64px 72px",
        backgroundColor: "#0a0a0a",
        backgroundImage: `radial-gradient(circle at 100% 0%, ${BRAND_HEX}40, transparent 55%)`,
        color: "#fafafa",
        borderBottom: `12px solid ${BRAND_HEX}`,
      }}
    >
      <div style={{ display: "flex", fontSize: 34, fontWeight: 600 }}>
        <span>Defied</span>
        <span style={{ color: BRAND_HEX, marginLeft: 10 }}>Prism</span>
      </div>
      <div style={{ display: "flex", flexDirection: "column", gap: 24 }}>
        <div style={{ display: "flex", fontSize: titleSize, fontWeight: 700, lineHeight: 1.1 }}>
          {title}
        </div>
        {description ? (
          <div
            style={{
              display: "flex",
              fontSize: description.length > 130 ? 28 : 32,
              lineHeight: 1.35,
              color: "#a3a3a3",
            }}
          >
            {description}
          </div>
        ) : null}
      </div>
      <div style={{ display: "flex", justifyContent: "space-between", fontSize: 26, color: "#a3a3a3" }}>
        <span>{SITE_HOST}</span>
        <span>React · Vue · Tailwind · CSS Modules</span>
      </div>
    </div>,
    OG_SIZE,
  );
}
