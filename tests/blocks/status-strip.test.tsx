import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";

import "../setup";

import { block, statusStripData } from "../helpers";

describe("StatusStripBlock", () => {
  afterEach(() => {
    cleanup();
  });

  it("renders item labels and values", async () => {
    const { StatusStripBlock } = await import("@/base/blocks/StatusStripBlock");
    const { I18nProvider } = await import("@/i18n/I18nProvider");
    const descriptor = block("status_strip", "test-status", statusStripData());

    render(
      <I18nProvider>
        <StatusStripBlock block={descriptor} />
      </I18nProvider>,
    );

    expect(screen.getByText("Uptime")).toBeDefined();
    expect(screen.getByText("99.9%")).toBeDefined();
    expect(screen.getByText("Errors")).toBeDefined();
    expect(screen.getByText("3")).toBeDefined();
  });

  it("draws values in bold with tabular numbers (numbers are bold)", async () => {
    const { StatusStripBlock } = await import("@/base/blocks/StatusStripBlock");
    const { I18nProvider } = await import("@/i18n/I18nProvider");
    render(
      <I18nProvider>
        <StatusStripBlock block={block("status_strip", "test-status-type", statusStripData())} />
      </I18nProvider>,
    );
    const value = screen.getByText("99.9%");
    expect(value.className).toContain("font-bold");
    expect(value.className).toContain("tabular-nums");
  });

  it("derives score item when score is present", async () => {
    const { StatusStripBlock } = await import("@/base/blocks/StatusStripBlock");
    const { I18nProvider } = await import("@/i18n/I18nProvider");
    const descriptor = block("status_strip", "test-status-score", statusStripData());

    render(
      <I18nProvider>
        <StatusStripBlock block={descriptor} />
      </I18nProvider>,
    );

    expect(screen.getByText("Score")).toBeDefined();
    expect(screen.getByText("85%")).toBeDefined();
  });

  it("returns null when no items and no score", async () => {
    const { StatusStripBlock } = await import("@/base/blocks/StatusStripBlock");
    const { I18nProvider } = await import("@/i18n/I18nProvider");
    const data = { items: [] };
    const descriptor = block("status_strip", "test-status-empty", data);

    const { container } = render(
      <I18nProvider>
        <StatusStripBlock block={descriptor} />
      </I18nProvider>,
    );

    expect(container.innerHTML).toBe("");
  });

  it("accents the whole strip with its tone", async () => {
    const { StatusStripBlock } = await import("@/base/blocks/StatusStripBlock");
    const { I18nProvider } = await import("@/i18n/I18nProvider");
    const descriptor = block("status_strip", "test-status-tone", {
      ...statusStripData(),
      tone: "danger",
    });

    render(
      <I18nProvider>
        <StatusStripBlock block={descriptor} />
      </I18nProvider>,
    );

    // The accent is not colour only: the region names its tone.
    const strip = screen.getByRole("status", { name: "System status, critical" });
    expect(strip.getAttribute("data-tone")).toBe("danger");
    expect(strip.className).toContain("border-l-destructive");
  });

  it("draws an unknown strip tone as a neutral accent", async () => {
    const { StatusStripBlock } = await import("@/base/blocks/StatusStripBlock");
    const { I18nProvider } = await import("@/i18n/I18nProvider");
    const descriptor = block("status_strip", "test-status-unknown-tone", {
      ...statusStripData(),
      tone: "plasma",
    });

    render(
      <I18nProvider>
        <StatusStripBlock block={descriptor} />
      </I18nProvider>,
    );

    const strip = screen.getByRole("status", { name: "System status, neutral" });
    expect(strip.getAttribute("data-tone")).toBe("neutral");
  });

  it("has no accent when the strip carries no tone", async () => {
    const { StatusStripBlock } = await import("@/base/blocks/StatusStripBlock");
    const { I18nProvider } = await import("@/i18n/I18nProvider");
    const data: { tone?: string } & Omit<ReturnType<typeof statusStripData>, "tone"> =
      statusStripData();
    delete data.tone;
    const descriptor = block("status_strip", "test-status-no-tone", data);

    render(
      <I18nProvider>
        <StatusStripBlock block={descriptor} />
      </I18nProvider>,
    );

    const strip = screen.getByRole("status", { name: "System status" });
    expect(strip.getAttribute("data-tone")).toBeNull();
    expect(strip.className).not.toContain("border-l-");
  });

  it("colours each item dot from its tone, unknown as neutral", async () => {
    const { StatusStripBlock } = await import("@/base/blocks/StatusStripBlock");
    const { I18nProvider } = await import("@/i18n/I18nProvider");
    const descriptor = block("status_strip", "test-status-items", {
      items: [{ key: "odd", label: "Odd", value: "1", tone: "plasma" }],
    });

    render(
      <I18nProvider>
        <StatusStripBlock block={descriptor} />
      </I18nProvider>,
    );

    expect(screen.getByLabelText("Odd: 1, neutral")).toBeDefined();
  });
});
