import type { MetadataRoute } from "next";

import { source } from "@/lib/source";
import { absoluteUrl, isComponentPage } from "@/lib/site";

export default function sitemap(): MetadataRoute.Sitemap {
  const docs = source.getPages().map((page) => ({
    url: absoluteUrl(page.url),
    changeFrequency: "weekly" as const,
    priority: isComponentPage(page.slugs) ? 0.7 : 0.9,
  }));
  return [{ url: absoluteUrl("/"), changeFrequency: "weekly", priority: 1 }, ...docs];
}
