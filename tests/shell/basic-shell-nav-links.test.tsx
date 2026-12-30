/**
 * BasicShell navigation links — an internal href goes through Inertia with
 * prefetch; an https href of another site, or any node with a `target`, renders
 * a plain anchor with no prefetch and a safe 'rel'. An http one opens only when
 * the page allows its site.
 */

import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";

import "../setup";

import { BasicShell } from "@/base/shell/BasicShell";
import type { NavigationNode } from "@/contracts/navigation";
import { I18nProvider } from "@/i18n/I18nProvider";

import { mockUsePage } from "../setup";

function renderNav(tree: NavigationNode[]) {
  mockUsePage.mockReturnValue({
    props: {
      theme: { appearance: "light", strings: {} },
      flash: {},
      locale: "en",
      scope: {},
      navigation: { tree, activeKey: "", footer: [] },
    },
    url: "/dashboard",
  });

  return render(
    <I18nProvider>
      <BasicShell>
        <div>content</div>
      </BasicShell>
    </I18nProvider>,
  );
}

describe("BasicShell breadcrumbs", () => {
  afterEach(cleanup);

  it("opens one marked as external in another tab, and only that one", () => {
    mockUsePage.mockReturnValue({
      props: {
        contract: {
          page: {
            key: "p",
            title: "Page",
            breadcrumbs: [
              { label: "Site", href: "https://example.com/", external: true },
              { label: "Tasks", href: "/tasks" },
              { label: "Refused", href: "http://example.com/", external: true },
            ],
          },
        },
      },
      url: "/dashboard",
    });
    render(
      <I18nProvider>
        <BasicShell>content</BasicShell>
      </I18nProvider>,
    );
    const site = screen.getByRole("link", { name: "Site" });
    expect(site).toHaveAttribute("target", "_blank");
    expect(site).toHaveAttribute("rel", "noopener noreferrer");
    expect(screen.getByRole("link", { name: "Tasks" })).not.toHaveAttribute("target");
    expect(screen.queryByRole("link", { name: "Refused" })).toBeNull();
  });
});

describe("BasicShell navigation links", () => {
  afterEach(cleanup);

  it("keeps an internal href on the Inertia link with prefetch", () => {
    renderNav([{ key: "home", label: "Home", href: "/home" }]);
    const link = screen.getByRole("link", { name: "Home" });
    expect(link.getAttribute("href")).toBe("/home");
    expect(link.getAttribute("prefetch")).toBe("hover");
    expect(link.getAttribute("target")).toBeNull();
  });

  it.each([
    ["https://example.com/docs", "https absolute"],
    ["HTTPS://example.com/docs", "uppercase scheme"],
  ])("renders %s (%s) as a plain anchor without prefetch", (href) => {
    renderNav([{ key: "ext", label: "Docs", href }]);
    const link = screen.getByRole("link", { name: "Docs" });
    expect(link.getAttribute("href")).toBe(href);
    expect(link.getAttribute("prefetch")).toBeNull();
    expect(link.getAttribute("rel")).toBe("noopener noreferrer");
  });

  it("renders an http address of another site as its text", () => {
    renderNav([{ key: "ext", label: "Docs", href: "http://example.com/docs" }]);
    expect(screen.getByText("Docs")).toBeVisible();
    expect(screen.queryByRole("link", { name: "Docs" })).toBeNull();
  });

  it("renders an internal href with a target as a plain anchor opening in that target", () => {
    renderNav([{ key: "help", label: "Help", href: "/help", target: "_blank" }]);
    const link = screen.getByRole("link", { name: "Help" });
    expect(link.getAttribute("href")).toBe("/help");
    expect(link.getAttribute("target")).toBe("_blank");
    expect(link.getAttribute("rel")).toBe("noopener noreferrer");
    expect(link.getAttribute("prefetch")).toBeNull();
  });

  it("does not treat a path that merely contains 'http' as external", () => {
    renderNav([{ key: "x", label: "Proxy", href: "/http://nope" }]);
    const link = screen.getByRole("link", { name: "Proxy" });
    expect(link.getAttribute("prefetch")).toBe("hover");
  });
});

describe("BasicShell navigation tone and badge", () => {
  afterEach(cleanup);

  it("draws a status icon from the node tone, its shape not only its colour (#206)", () => {
    const { container } = renderNav([
      { key: "q", label: "Queue", href: "/q", tone: "warning" },
      { key: "r", label: "Runs", href: "/r", tone: "success" },
    ]);
    const [warning, success] = Array.from(
      container.querySelectorAll("[data-testid='nav-tone-dot']"),
    );
    expect(warning.tagName.toLowerCase()).toBe("svg");
    expect(warning.getAttribute("data-tone")).toBe("warning");
    expect(warning.getAttribute("class")).toContain("text-warning-text");
    // Two tones, two shapes: the drawings differ, not just the colour.
    expect(warning.innerHTML).not.toBe(success.innerHTML);
  });

  it("draws an unknown tone as neutral", () => {
    const { container } = renderNav([{ key: "q", label: "Queue", href: "/q", tone: "plasma" }]);
    const dot = container.querySelector("[data-testid='nav-tone-dot']");
    expect(dot?.getAttribute("data-tone")).toBe("neutral");
  });

  it("names the tone for screen readers, not by colour alone", () => {
    renderNav([{ key: "q", label: "Queue", href: "/q", tone: "danger" }]);
    expect(screen.getByRole("link", { name: "Queue, critical" })).toBeDefined();
  });

  it("draws no dot without a tone", () => {
    const { container } = renderNav([{ key: "q", label: "Queue", href: "/q" }]);
    expect(container.querySelector("[data-testid='nav-tone-dot']")).toBeNull();
  });

  it("renders a strong badge as a solid fill in the node tone", () => {
    renderNav([
      { key: "q", label: "Queue", href: "/q", badge: "7", tone: "danger", badgeEmphasis: "strong" },
    ]);
    const badge = screen.getByText("7");
    expect(badge.getAttribute("data-emphasis")).toBe("strong");
    expect(badge.className).toContain("bg-destructive");
    // The badge sits beside the link, so the link name is its label and tone.
    expect(screen.getByRole("link", { name: "Queue, critical" })).toBeDefined();
  });

  it("gives a strong warning badge dark text for contrast", () => {
    renderNav([
      {
        key: "q",
        label: "Queue",
        href: "/q",
        badge: "3",
        tone: "warning",
        badgeEmphasis: "strong",
      },
    ]);
    const badge = screen.getByText("3");
    expect(badge.className).toContain("bg-warning");
    expect(badge.className).toContain("text-warning-foreground");
    expect(badge.className).not.toContain("text-white");
  });

  it("renders a subtle badge as a tinted pill", () => {
    renderNav([
      { key: "q", label: "Queue", href: "/q", badge: "7", tone: "info", badgeEmphasis: "subtle" },
    ]);
    const badge = screen.getByText("7");
    expect(badge.getAttribute("data-emphasis")).toBe("subtle");
    expect(badge.className).toContain("bg-info-subtle");
  });

  it("falls back to the subtle styling for an unknown emphasis", () => {
    renderNav([{ key: "q", label: "Queue", href: "/q", badge: "7", badgeEmphasis: "loud" }]);
    const badge = screen.getByText("7");
    expect(badge.getAttribute("data-emphasis")).toBe("subtle");
    expect(badge.className).toContain("bg-muted");
  });
});
