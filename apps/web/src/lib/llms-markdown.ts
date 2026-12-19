// Turns a docs page's MDX source into plain Markdown for llms-full.txt by
// expanding the custom components that carry the real content: <Demo> into
// its React and Vue source, <ApiReference> into props/events/slots tables.

import api from "@/generated/docs-api.json";
import demos from "@/generated/docs-sources.json";

type Row = { name: string; type?: string; default?: string; description?: string; required?: boolean };
type Part = { name: string; props?: Row[]; events?: Row[]; slots?: Row[] };
type ApiEntry = { react?: Part[]; vue?: Part[] };

const API = api as Record<string, ApiEntry>;
const DEMOS = demos as Record<string, { react?: string; vue?: string }>;

export function mdxToMarkdown(source: string): string {
  return stripFrontmatter(source)
    .replace(/<Demo\s+id="([^"]+)"\s*\/>/g, (_, id: string) => demoMarkdown(id))
    .replace(/<ApiReference\s+component="([^"]+)"\s*\/>/g, (_, name: string) => apiMarkdown(name))
    .trim();
}

function stripFrontmatter(text: string): string {
  return text.replace(/^---\r?\n[\s\S]*?\r?\n---\r?\n/, "");
}

function demoMarkdown(id: string): string {
  const demo = DEMOS[id];
  if (!demo) throw new Error(`llms-full: no demo source for <Demo id="${id}" />`);
  return [
    demo.react && `React:\n\n\`\`\`tsx\n${demo.react.trim()}\n\`\`\``,
    demo.vue && `Vue:\n\n\`\`\`vue\n${demo.vue.trim()}\n\`\`\``,
  ]
    .filter(Boolean)
    .join("\n\n");
}

function apiMarkdown(component: string): string {
  const entry = API[component];
  if (!entry) throw new Error(`llms-full: no API data for <ApiReference component="${component}" />`);
  const sections = (["react", "vue"] as const).flatMap((framework) =>
    (entry[framework] ?? []).map((part) => partMarkdown(framework, part)),
  );
  return sections.join("\n\n");
}

function partMarkdown(framework: "react" | "vue", part: Part): string {
  const label = framework === "react" ? "React" : "Vue";
  const tables = [
    table("Props", part.props, true),
    table("Events", part.events, false),
    table("Slots", part.slots, false),
  ].filter(Boolean);
  return [`### ${part.name} (${label})`, ...(tables.length ? tables : ["No props."])].join("\n\n");
}

function table(title: string, rows: Row[] | undefined, withDefault: boolean): string {
  if (!rows?.length) return "";
  const head = withDefault
    ? "| Name | Type | Default | Description |\n| --- | --- | --- | --- |"
    : "| Name | Type | Description |\n| --- | --- | --- |";
  const body = rows.map((row) => {
    const name = `\`${row.name}\`${row.required ? " (required)" : ""}`;
    const cells = withDefault
      ? [name, code(row.type), code(row.default), cell(row.description)]
      : [name, code(row.type), cell(row.description)];
    return `| ${cells.join(" | ")} |`;
  });
  return `**${title}**\n\n${head}\n${body.join("\n")}`;
}

function code(value: string | undefined): string {
  return value ? `\`${cell(value)}\`` : "";
}

function cell(value: string | undefined): string {
  return (value ?? "").replace(/\r?\n/g, " ").replace(/\|/g, "\\|").trim();
}
