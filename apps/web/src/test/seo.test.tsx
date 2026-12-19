import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";

import { JsonLd } from "@/components/seo/json-ld";
import { absoluteUrl, docOgImagePath, docTitle, isComponentPage } from "@/lib/site";

describe("docTitle", () => {
  it("adds the framework query to component pages only", () => {
    expect(docTitle("Alert", ["components", "alert"])).toBe("Alert component for React & Vue");
    expect(docTitle("Installation", ["installation"])).toBe("Installation");
    expect(docTitle("Introduction", undefined)).toBe("Introduction");
  });
});

describe("isComponentPage", () => {
  it("matches /docs/components/<name> and nothing deeper or shallower", () => {
    expect(isComponentPage(["components", "alert"])).toBe(true);
    expect(isComponentPage(["components"])).toBe(false);
    expect(isComponentPage(["components", "alert", "x"])).toBe(false);
    expect(isComponentPage(["installation"])).toBe(false);
  });
});

describe("docOgImagePath", () => {
  it("matches the /og/docs/[...slug] route shape, root page included", () => {
    expect(docOgImagePath(["components", "alert"])).toBe("/og/docs/components/alert/image.png");
    expect(docOgImagePath(undefined)).toBe("/og/docs/image.png");
  });
});

describe("absoluteUrl", () => {
  it("resolves paths against the production origin", () => {
    expect(absoluteUrl("/docs")).toBe("https://prism.defied.dev/docs");
  });
});

describe("JsonLd", () => {
  it("can't be broken out of by a closing script tag in the data", () => {
    const payload = { name: "</script><img src=x onerror=alert(1)>" };
    // The server HTML is what the browser's parser sees, so check that, not the DOM
    const html = renderToStaticMarkup(<JsonLd data={payload} />);
    expect(html.match(/<\/script>/gi)).toHaveLength(1);
    const body = html.replace(/^<script[^>]*>/, "").replace(/<\/script>$/, "");
    expect(JSON.parse(body)).toEqual(payload);
  });
});
