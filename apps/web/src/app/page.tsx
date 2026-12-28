import { IconBrandGithub } from "@tabler/icons-react";
import type { Metadata } from "next";

import stats from "@/generated/stats.json";
import { ModeToggle } from "@/components/mode-toggle";
import { Command } from "@/components/site/copy-button";
import { Gallery } from "@/components/site/gallery";
import { Install } from "@/components/site/install";
import { HeroPrism } from "@/components/site/hero-prism";
import { MachineVisualizer } from "@/components/site/machine-visualizer";
import { StackMatrix } from "@/components/site/stack-matrix";
import Section from "@/components/home/Section";
import { homeSchema } from "@/components/seo/home-schema";
import { JsonLd } from "@/components/seo/json-ld";
import { BASE_OPEN_GRAPH, GITHUB_URL, HOME_TITLE, NPM_CLI_URL, SITE_DESCRIPTION } from "@/lib/site";

export const metadata: Metadata = {
  title: { absolute: HOME_TITLE },
  alternates: { canonical: "/" },
  openGraph: {
    ...BASE_OPEN_GRAPH,
    type: "website",
    title: HOME_TITLE,
    description: SITE_DESCRIPTION,
    url: "/",
  },
  twitter: { card: "summary_large_image", title: HOME_TITLE, description: SITE_DESCRIPTION },
};

const NAV = [
  ["Code", "#code"],
  ["Components", "#components"],
  ["How it works", "#machine"],
  ["Install", "#install"],
] as const;

const FOOTER = [
  ["This page", NAV],
  [
    "Project",
    [
      ["Docs", "/docs"],
      ["GitHub", GITHUB_URL],
      ["npm", NPM_CLI_URL],
    ],
  ],
] as const;

/** What someone would otherwise find out after installing. */
const LIMITS = [
  [
    "It has a runtime dependency",
    "The markup and styles are yours, but focus handling, keyboard navigation and state come from @defied/prism-core and @defied/prism-react or -vue, and the design tokens from @defied/prism-tokens. Fixes in them reach you with an npm update.",
  ],
  [
    "Regenerating overwrites your edits",
    "Edit components freely. If you later run sync to update them or switch styling, it writes them again from scratch, so commit first.",
  ],
  [
    "Browser tests run in Chromium only",
    "Focus, pointer, popup positioning and hydration are tested there, in React and Vue. Firefox and Safari aren't covered yet.",
  ],
  [
    "It's new",
    "Few projects use it so far. If something breaks in yours, please open an issue.",
  ],
] as const;

export default function Home() {
  return (
    <div className="min-h-svh">
      <JsonLd data={homeSchema} />
      <header className="sticky top-0 z-40 border-b bg-background/80 backdrop-blur">
        <nav aria-label="Main" className="mx-auto flex h-16 max-w-6xl items-center gap-8 px-4 sm:px-6">
          <a href="/" className="font-lora text-lg">
            Defied Prism
          </a>
          <ul className="hidden gap-5 text-sm font-medium text-foreground/80 md:flex">
            {NAV.map(([label, href]) => (
              <li key={href}>
                <a className="hover:text-foreground" href={href}>
                  {label}
                </a>
              </li>
            ))}
          </ul>
          <div className="ml-auto flex items-center gap-3">
            <a className="text-sm font-medium text-foreground/80 hover:text-foreground" href="/docs">
              Docs
            </a>
            <a
              className="grid size-9 place-items-center rounded-md text-foreground/80 hover:bg-muted hover:text-foreground"
              href={GITHUB_URL}
              aria-label="GitHub"
            >
              <IconBrandGithub aria-hidden="true" className="size-5" />
            </a>
            <ModeToggle />
          </div>
        </nav>
      </header>

      <main id="top">
        <section aria-labelledby="hero-title" className="relative overflow-hidden">
          <div className="mx-auto max-w-6xl px-4 py-16 sm:px-6 sm:py-24">
            <h1
              id="hero-title"
              className="max-w-3xl text-balance font-lora text-4xl leading-[1.1] tracking-tight sm:text-5xl lg:text-6xl"
            >
              React and Vue components in Tailwind, CSS&nbsp;Modules or plain&nbsp;CSS
            </h1>
            <p className="mt-6 max-w-2xl text-lg text-muted-foreground">
              Prism adds the source of {stats.components} accessible components to your project, in the
              styling it already uses. Edit them like any other file. One command regenerates them all in
              another styling, replacing your edits.
            </p>
            <div className="mt-8 flex max-w-xl flex-col gap-3 sm:flex-row sm:items-center">
              <div className="min-w-0 flex-1">
                <Command>npx @defied/prism-cli init</Command>
              </div>
              <a
                href={GITHUB_URL}
                className="inline-flex h-10 items-center justify-center gap-2 rounded-lg border bg-background px-4 text-sm font-medium hover:bg-muted"
              >
                <IconBrandGithub aria-hidden="true" className="size-4" />
                View source
              </a>
            </div>
          </div>
          <HeroPrism
            animationType="hover"
            timeScale={0.5}
            height={3.5}
            baseWidth={5.5}
            scale={1.2}
            hueShift={0}
            colorFrequency={0.25}
            noise={0}
            glow={0.5}
          />
        </section>

        <Section
          id="code"
          band
          title="See the code before you install it"
          lead={
            <>
              Pick a component, a framework and a styling. The preview is the generated component, running
              in that framework. The code is what <code>prism add</code> writes to your project.
            </>
          }
        >
          <StackMatrix />
        </Section>

        <Section
          id="components"
          title={`Seven of the ${stats.components} components`}
          lead="Every component works in React and Vue. In CI, each one is generated in all three stylings, rendered, and checked for accessibility problems with axe."
        >
          <Gallery />
          <p className="mt-6">
            <a className="font-medium text-foreground underline underline-offset-4" href="/docs/components/button">
              See all {stats.components} in the docs
            </a>
          </p>
        </Section>

        <Section
          id="machine"
          band
          title="React and Vue share the same logic"
          lead="When a component has states with timing or ordering, its logic is a state machine in the core package, and the React and Vue versions connect it to the DOM. This is the Button's, running in both."
        >
          <MachineVisualizer />
        </Section>

        <Section
          id="install"
          title="Install"
          lead="Run these in your React or Vue project. The first command asks which styling you use."
        >
          <div className="max-w-2xl">
            <Install />
          </div>
        </Section>

        <Section id="limits" band title="Before you use it">
          <dl className="grid gap-x-12 gap-y-8 sm:grid-cols-2">
            {LIMITS.map(([title, text]) => (
              <div key={title}>
                <dt className="font-medium">{title}</dt>
                <dd className="mt-1 text-muted-foreground">{text}</dd>
              </div>
            ))}
          </dl>
        </Section>
      </main>

      <footer className="border-t">
        <div className="mx-auto flex max-w-6xl flex-col gap-10 px-4 py-12 sm:flex-row sm:justify-between sm:px-6">
          <div>
            <p className="font-lora text-lg">Defied Prism</p>
            <p className="mt-1 text-sm text-muted-foreground">MIT licensed. © 2026 Defied.</p>
          </div>
          <div className="flex gap-12 text-sm">
            {FOOTER.map(([heading, links]) => (
              <div key={heading}>
                <p className="font-medium">{heading}</p>
                <ul className="mt-2 space-y-1 text-muted-foreground">
                  {links.map(([label, href]) => (
                    <li key={href}>
                      <a className="hover:text-foreground" href={href}>
                        {label}
                      </a>
                    </li>
                  ))}
                </ul>
              </div>
            ))}
          </div>
        </div>
      </footer>
    </div>
  );
}
