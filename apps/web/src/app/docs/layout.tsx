import { DocsLayout } from "fumadocs-ui/layouts/docs";

import { source } from "@/lib/source";
import { GITHUB_URL } from "@/lib/site";

export default function Layout({ children }: LayoutProps<"/docs">) {
  return (
    <DocsLayout
      tree={source.getPageTree()}
      githubUrl={GITHUB_URL}
      links={[
        { text: "Home", url: "/" },
        { text: "Install", url: "/docs/installation" },
      ]}
      nav={{
        title: (
          <span className="font-lora text-lg">
            Defied <span className="text-primary">Prism</span>
          </span>
        ),
      }}
    >
      {children}
    </DocsLayout>
  );
}
