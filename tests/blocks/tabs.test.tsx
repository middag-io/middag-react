import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";

import "../setup";

import { block, tabsData } from "../helpers";

// Mock resolveBlock to avoid needing full registry setup.
// TabsBlock resolves inner blocks via resolveBlock().
vi.mock("@/engine/registries", async () => {
  const actual = await vi.importActual<typeof import("@/engine/registries")>("@/engine/registries");
  return {
    ...actual,
    resolveBlock: vi.fn().mockReturnValue(undefined),
  };
});

describe("TabsBlock", () => {
  afterEach(() => {
    cleanup();
  });

  it("renders tab labels", async () => {
    const { TabsBlock } = await import("@/base/blocks/TabsBlock");
    const { I18nProvider } = await import("@/i18n/I18nProvider");
    const descriptor = block("tabs", "test-tabs", tabsData());

    render(
      <I18nProvider>
        <TabsBlock block={descriptor} />
      </I18nProvider>,
    );

    expect(screen.getByText("General")).toBeDefined();
    expect(screen.getByText("Advanced")).toBeDefined();
  });

  it("renders default tab as active", async () => {
    const { TabsBlock } = await import("@/base/blocks/TabsBlock");
    const { I18nProvider } = await import("@/i18n/I18nProvider");
    const descriptor = block("tabs", "test-tabs-default", tabsData());

    render(
      <I18nProvider>
        <TabsBlock block={descriptor} />
      </I18nProvider>,
    );

    // The "General" trigger should have data-state="active"
    const generalTrigger = screen.getByText("General").closest("[role='tab']");
    expect(generalTrigger).not.toBeNull();
    expect(generalTrigger!.getAttribute("data-state")).toBe("active");
  });

  it("draws a tab when it is opened, and keeps it, hidden, when another one is", async () => {
    const { TabsBlock } = await import("@/base/blocks/TabsBlock");
    const { I18nProvider } = await import("@/i18n/I18nProvider");
    const { resolveBlock } = await import("@/engine/registries");
    const drawn = vi.fn();
    vi.mocked(resolveBlock).mockReturnValue(({ block: { key } }) => {
      drawn(key);
      return <input aria-label={key} />;
    });
    const tab = (id: string) => ({
      id,
      label: id,
      blocks: [{ type: "x", key: `in ${id}`, data: {} }],
    });
    render(
      <I18nProvider>
        <TabsBlock block={block("tabs", "t", { tabs: [tab("a"), tab("b")] }) as never} />
      </I18nProvider>,
    );
    expect(new Set(drawn.mock.calls.flat())).toEqual(new Set(["in a"]));

    fireEvent.change(screen.getByLabelText("in a"), { target: { value: "typed" } });
    fireEvent.mouseDown(screen.getByRole("tab", { name: "b" }), { button: 0 });
    expect(screen.getByLabelText("in b")).toBeVisible();
    expect(screen.getByLabelText("in a")).not.toBeVisible();
    expect(screen.getByLabelText("in a")).toHaveValue("typed");
    vi.mocked(resolveBlock).mockReset();
    vi.mocked(resolveBlock).mockReturnValue(undefined);
  });

  it("disables a tab trigger marked disabled and leaves the rest enabled", async () => {
    const { TabsBlock } = await import("@/base/blocks/TabsBlock");
    const { I18nProvider } = await import("@/i18n/I18nProvider");
    const data = tabsData();
    data.tabs[1] = { ...data.tabs[1], disabled: true };
    const descriptor = block("tabs", "test-tabs-disabled", data);

    render(
      <I18nProvider>
        <TabsBlock block={descriptor} />
      </I18nProvider>,
    );

    const generalTrigger = screen.getByText("General").closest("[role='tab']");
    const advancedTrigger = screen.getByText("Advanced").closest("[role='tab']");

    expect(generalTrigger).not.toHaveAttribute("disabled");
    expect(advancedTrigger).toHaveAttribute("disabled");
  });

  it("renders empty div when tabs array is empty", async () => {
    const { TabsBlock } = await import("@/base/blocks/TabsBlock");
    const { I18nProvider } = await import("@/i18n/I18nProvider");
    const data = { tabs: [], defaultTab: undefined };
    const descriptor = block("tabs", "test-tabs-empty", data);

    const { container } = render(
      <I18nProvider>
        <TabsBlock block={descriptor} />
      </I18nProvider>,
    );

    // Should render an empty div, no tabs
    expect(container.querySelector("[role='tablist']")).toBeNull();
  });

  it("renders a localized, token-styled fallback for unknown inner blocks", async () => {
    const { TabsBlock } = await import("@/base/blocks/TabsBlock");
    const { I18nProvider } = await import("@/i18n/I18nProvider");
    const descriptor = block("tabs", "test-tabs-unknown", tabsData());

    const { container } = render(
      <I18nProvider>
        <TabsBlock block={descriptor} />
      </I18nProvider>,
    );

    // Localized label (en) instead of the raw hardcoded English string.
    expect(container.textContent).toContain("Unknown block type:");
    // The block type shows inside a <code>, not interpolated into the sentence.
    expect(container.querySelector("code")?.textContent).toBe("empty_state");
    // No inline dashed-border style — replaced by Tailwind tokens.
    expect(container.querySelector('[style*="dashed"]')).toBeNull();
  });
});
