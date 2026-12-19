import { OG_SIZE, renderOgImage } from "@/lib/og";
import { SITE_DESCRIPTION, SITE_NAME } from "@/lib/site";

export const alt = `${SITE_NAME}: accessible React and Vue components`;
export const size = OG_SIZE;
export const contentType = "image/png";

export default function OpengraphImage() {
  return renderOgImage({
    title: "Accessible React & Vue components, generated into your repo",
    description: SITE_DESCRIPTION,
  });
}
