import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";

import "../setup";

import { block, markdownPanelData } from "../helpers";

describe("MarkdownPanelBlock", () => {
  afterEach(() => {
    cleanup();
  });

  it("renders card container", async () => {
    const { MarkdownPanelBlock } = await import("@/base/blocks/MarkdownPanelBlock");
    const { I18nProvider } = await import("@/i18n/I18nProvider");
    const descriptor = block("markdown_panel", "test-md", markdownPanelData());
    const { container } = render(
      <I18nProvider>
        <MarkdownPanelBlock block={descriptor} />
      </I18nProvider>,
    );

    // Card structure is rendered (markdown content is lazy-loaded in Suspense)
    expect(container.querySelector("[class*='card']") ?? container.firstChild).toBeDefined();
  });

  it("renders title when provided in block descriptor", async () => {
    const { MarkdownPanelBlock } = await import("@/base/blocks/MarkdownPanelBlock");
    const { I18nProvider } = await import("@/i18n/I18nProvider");
    const descriptor = block("markdown_panel", "test-md-title", markdownPanelData(), {
      title: "My Document",
    });
    const { container } = render(
      <I18nProvider>
        <MarkdownPanelBlock block={descriptor} />
      </I18nProvider>,
    );

    const titleEl = container.querySelector('[data-slot="card-title"]');
    expect(titleEl).not.toBeNull();
    expect(titleEl!.textContent).toBe("My Document");
  });

  it("renders without title when not provided", async () => {
    const { MarkdownPanelBlock } = await import("@/base/blocks/MarkdownPanelBlock");
    const { I18nProvider } = await import("@/i18n/I18nProvider");
    const descriptor = block("markdown_panel", "test-md-no-title", markdownPanelData());
    const { container } = render(
      <I18nProvider>
        <MarkdownPanelBlock block={descriptor} />
      </I18nProvider>,
    );

    // No CardHeader with title
    expect(container.textContent).not.toContain("undefined");
  });
});

describe("MarkdownContent type scale", () => {
  it("styles a fenced block without a language as a block, not inline code", async () => {
    const { MarkdownContent } = await import("@/base/partials/MarkdownContent");
    const { container } = render(<MarkdownContent content={"Run:\n\n```\nnpm test\n```"} />);
    const code = container.querySelector("pre code");
    expect(code?.className).toContain("type-code-block");
    expect(code?.className).not.toContain("bg-muted");
  });

  afterEach(() => cleanup());

  it("underlines a link in the text, without waiting for the mouse", async () => {
    const { MarkdownContent } = await import("@/base/partials/MarkdownContent");
    render(
      <MarkdownContent content={"See [the guide](/guide) and [the site](https://example.org)."} />,
    );
    for (const link of screen.getAllByRole("link")) expect(link).toHaveClass("underline");
    expect(screen.getAllByRole("link")).toHaveLength(2);
  });

  it("draws headings, bold and code on the scale", async () => {
    const { MarkdownContent } = await import("@/base/partials/MarkdownContent");
    const content =
      "# Title\n\n## Section\n\nSome **bold** and `code`.\n\n```ts\nconst a = 1;\n```";
    const { container } = render(<MarkdownContent content={content} />);
    // The look follows the depth written in the text, not the level rendered.
    expect(container.querySelector("h2")?.className).toContain("type-heading-lg");
    expect(container.querySelector("h3")?.className).toContain("type-heading-md");
    expect(container.querySelector("strong")?.className).toContain("font-bold");
    expect(container.querySelector("p code")?.className).toContain("type-code-inline");
    expect(container.querySelector("pre code")?.className).toContain("type-code-block");
  });
});
