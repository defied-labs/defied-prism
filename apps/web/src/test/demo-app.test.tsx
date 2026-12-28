import { describe, expect, it, vi } from "vitest";
import { render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";

import stats from "@/generated/stats.json";
import { GITHUB_URL } from "@/lib/site";
import Home from "../app/page";

vi.mock("next-themes", () => ({ useTheme: () => ({ resolvedTheme: "light", setTheme: vi.fn() }) }));

describe("Showcase page", () => {
  const codeSection = () => screen.getByRole("region", { name: "See the code before you install it" });

  it("says what it is, and links to the source", () => {
    render(<Home />);
    expect(screen.getByRole("heading", { level: 1 })).toHaveTextContent(
      "React and Vue components in Tailwind, CSS Modules or plain CSS",
    );
    const header = screen.getByRole("navigation", { name: "Main" });
    expect(within(header).getByRole("link", { name: "GitHub" })).toHaveAttribute("href", GITHUB_URL);
  });

  it("only claims what the registry holds", () => {
    render(<Home />);
    expect(screen.getByRole("heading", { name: `Seven of the ${stats.components} components` })).toBeInTheDocument();
    const gallery = document.querySelectorAll("#components ul > li");
    expect(gallery.length).toBe(7);
    // "Every component works in React and Vue", in "all three stylings"
    expect(stats.vueComponents).toBe(stats.components);
    expect(stats.stylings).toBe(3);
  });

  it("starts on React with Tailwind", async () => {
    render(<Home />);
    const code = codeSection();
    expect(within(code).getByRole("button", { name: "React" })).toHaveAttribute("aria-pressed", "true");
    expect(within(code).getByText("Running in React, styled with Tailwind")).toBeInTheDocument();
    expect(await within(code).findByRole("tab", { name: "Button.tsx" })).toBeInTheDocument();
    expect(within(code).getByLabelText("Button.tsx source")).toHaveTextContent('from "@defied/prism-react"');
  });

  it("shows the plain CSS output", async () => {
    const user = userEvent.setup();
    render(<Home />);
    const code = codeSection();
    await user.click(within(code).getByRole("button", { name: "Plain CSS" }));
    await user.click(await within(code).findByRole("tab", { name: "Button.css" }));
    expect(within(code).getByLabelText("Button.css source")).toHaveTextContent(".prism-button");
  });

  it("switches to the real Vue component inside the React page", async () => {
    const user = userEvent.setup();
    render(<Home />);
    const code = codeSection();
    await user.click(within(code).getByRole("button", { name: "Vue" }));
    await waitFor(
      () => expect(code.querySelector("[data-framework='vue'] [data-slot='button']")).not.toBeNull(),
      { timeout: 10_000 },
    );
    const vueButton = code.querySelector<HTMLElement>("[data-framework='vue'] [data-slot='button']")!;
    expect(vueButton).toHaveTextContent("Save changes");
    expect(vueButton.getAttribute("data-state")).toBe("idle");
  });
});
