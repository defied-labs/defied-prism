import { notFound } from "next/navigation";

import { source } from "@/lib/source";
import { renderOgImage } from "@/lib/og";
import { docTitle } from "@/lib/site";

export const revalidate = false;

// URL shape: /og/docs/<page slug...>/image.png (the root docs page is /og/docs/image.png)
export async function GET(_req: Request, { params }: RouteContext<"/og/docs/[...slug]">) {
  const { slug } = await params;
  const pageSlug = slug.slice(0, -1);
  const page = source.getPage(pageSlug);
  if (!page || slug.at(-1) !== "image.png") notFound();

  return renderOgImage({
    title: docTitle(page.data.title, pageSlug),
    description: page.data.description,
  });
}

export function generateStaticParams() {
  return source.getPages().map((page) => ({ slug: [...page.slugs, "image.png"] }));
}
