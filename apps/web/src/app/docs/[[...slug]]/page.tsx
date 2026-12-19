import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { createRelativeLink } from "fumadocs-ui/mdx";
import { DocsBody, DocsDescription, DocsPage, DocsTitle } from "fumadocs-ui/layouts/docs/page";

import { getMDXComponents } from "@/components/docs/mdx";
import { JsonLd } from "@/components/seo/json-ld";
import { source } from "@/lib/source";
import { OG_SIZE } from "@/lib/og";
import {
  absoluteUrl,
  BASE_OPEN_GRAPH,
  contentVersion,
  docOgImagePath,
  docTitle,
  SITE_NAME,
} from "@/lib/site";

export default async function Page(props: PageProps<"/docs/[[...slug]]">) {
  const params = await props.params;
  const page = source.getPage(params.slug);
  if (!page) notFound();

  const MDX = page.data.body;

  return (
    <DocsPage toc={page.data.toc} full={page.data.full}>
      <JsonLd data={breadcrumbs(page.data.title, page.url, params.slug)} />
      <DocsTitle>{page.data.title}</DocsTitle>
      <DocsDescription>{page.data.description}</DocsDescription>
      <DocsBody>
        <MDX components={getMDXComponents({ a: createRelativeLink(source, page) })} />
      </DocsBody>
    </DocsPage>
  );
}

// Home > Docs > Page, so results show a path instead of a bare URL
// (there's no components index page to link a middle crumb to)
function breadcrumbs(title: string, url: string, slug: readonly string[] | undefined) {
  const trail = [
    { name: SITE_NAME, url: "/" },
    { name: "Docs", url: "/docs" },
    ...(slug?.length ? [{ name: title, url }] : []),
  ];
  return {
    "@context": "https://schema.org",
    "@type": "BreadcrumbList",
    itemListElement: trail.map((crumb, i) => ({
      "@type": "ListItem",
      position: i + 1,
      name: crumb.name,
      item: absoluteUrl(crumb.url),
    })),
  };
}

export function generateStaticParams() {
  return source.generateParams();
}

export async function generateMetadata(props: PageProps<"/docs/[[...slug]]">): Promise<Metadata> {
  const params = await props.params;
  const page = source.getPage(params.slug);
  if (!page) notFound();

  const title = docTitle(page.data.title, params.slug);
  const description = page.data.description;
  const image = docOgImagePath(params.slug, contentVersion(title, description));
  return {
    title,
    description,
    alternates: { canonical: page.url },
    openGraph: {
      ...BASE_OPEN_GRAPH,
      type: "article",
      title,
      description,
      url: page.url,
      images: [{ url: image, ...OG_SIZE, alt: title }],
    },
    twitter: { card: "summary_large_image", title, description, images: [image] },
  };
}
