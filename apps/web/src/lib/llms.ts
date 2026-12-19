import { mdxToMarkdown } from "@/lib/llms-markdown";
import { source } from "@/lib/source";
import { absoluteUrl, isComponentPage, SITE_DESCRIPTION, SITE_NAME } from "@/lib/site";

type Page = ReturnType<typeof source.getPages>[number];

// llms files are for assistants, not search results: they duplicate the docs
// pages and would compete with them in the index
export const LLMS_HEADERS = {
  "Content-Type": "text/plain; charset=utf-8",
  "X-Robots-Tag": "noindex",
};

const INTRO = [
  `# ${SITE_NAME}`,
  "",
  `> ${SITE_DESCRIPTION}`,
  "",
  "Install a component with `npx @defied/prism-cli add <name>`. Every component ships for React and Vue, and for Tailwind, CSS Modules and plain CSS.",
];

/** Guides first, then components: the order the docs sidebar uses. */
function orderedPages(): { guides: Page[]; components: Page[] } {
  const pages = source.getPages();
  return {
    guides: pages.filter((p) => !isComponentPage(p.slugs)),
    components: pages.filter((p) => isComponentPage(p.slugs)),
  };
}

const link = (page: Page) =>
  `- [${page.data.title}](${absoluteUrl(page.url)}): ${page.data.description ?? ""}`;

/** The llms.txt index (https://llmstxt.org): one linked line per docs page. */
export function llmsIndex(): string {
  const { guides, components } = orderedPages();
  return [
    ...INTRO,
    "",
    "## Docs",
    "",
    ...guides.map(link),
    "",
    "## Components",
    "",
    ...components.map(link),
    "",
    "## Optional",
    "",
    `- [Full documentation](${absoluteUrl("/llms-full.txt")}): every docs page in one file, with demo source and API tables`,
    "",
  ].join("\n");
}

/** Every docs page as Markdown, in index order, with demos and API tables expanded. */
export async function llmsFull(): Promise<string> {
  const { guides, components } = orderedPages();
  const sections = await Promise.all(
    [...guides, ...components].map(async (page) => {
      const body = mdxToMarkdown(await page.data.getText("raw"));
      const summary = page.data.description ? `> ${page.data.description}\n\n` : "";
      return `# ${page.data.title}\n\nURL: ${absoluteUrl(page.url)}\n\n${summary}${body}`;
    }),
  );
  return [INTRO.join("\n"), ...sections].join("\n\n---\n\n") + "\n";
}
