import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";

import "../setup";

import { block } from "../helpers";

/**
 * Local ActionGridBlockData fixture on the current contract shape (target + intent).
 * `actionGridData` in ../helpers still carries the legacy { href, method } shape;
 * these tests pin the canonical ActionGridItem (ActionBase + title + description).
 */
function actionGridData() {
  return {
    items: [
      {
        id: "sync",
        label: "Sync Data",
        title: "Sync Data",
        description: "Synchronize all records",
        icon: "refresh",
        target: { kind: "request" as const, endpoint: "/api/sync", method: "post" as const },
        intent: "primary" as const,
      },
      {
        id: "export",
        label: "Export CSV",
        title: "Export CSV",
        description: "Download as CSV",
        icon: "download",
        target: { kind: "link" as const, href: "/api/export" },
        intent: "secondary" as const,
      },
    ],
  };
}

describe("ActionGridBlock", () => {
  afterEach(() => {
    cleanup();
  });

  it("renders item titles and labels", async () => {
    const { ActionGridBlock } = await import("@/base/blocks/ActionGridBlock");
    const { I18nProvider } = await import("@/i18n/I18nProvider");
    const descriptor = block("action_grid", "test-actions", actionGridData());

    render(
      <I18nProvider>
        <ActionGridBlock block={descriptor} />
      </I18nProvider>,
    );

    // ActionGridItem has title (card heading) and label (button text) — both show same text
    expect(screen.getAllByText("Sync Data").length).toBeGreaterThan(0);
    expect(screen.getAllByText("Export CSV").length).toBeGreaterThan(0);
  });

  it.each([
    ["primary", "default", null],
    ["secondary", "secondary", null],
    ["danger", "destructive", null],
    ["warning", "default", "warning"],
    // One that this version does not know is drawn as the most careful.
    ["erase_all", "destructive", null],
  ])("draws the button of the intent %s", async (intent, variant, tone) => {
    const { ActionGridBlock } = await import("@/base/blocks/ActionGridBlock");
    const { I18nProvider } = await import("@/i18n/I18nProvider");
    const { cn } = await import("@/lib/utils");
    const { buttonVariants } = await import("@/primitives/reui/button");
    const data = { items: [{ ...actionGridData().items[0]!, intent: intent as "primary" }] };
    render(
      <I18nProvider>
        <ActionGridBlock block={block("action_grid", "intents", data)} />
      </I18nProvider>,
    );
    const button = screen.getByRole("button", { name: "Sync Data" });
    const look = cn(buttonVariants({ variant: variant as "default", size: "sm" })).split(" ");
    expect(look.filter((name) => !button.classList.contains(name))).toEqual([]);
    expect(button.getAttribute("data-intent")).toBe(tone);
  });

  it("renders item descriptions", async () => {
    const { ActionGridBlock } = await import("@/base/blocks/ActionGridBlock");
    const { I18nProvider } = await import("@/i18n/I18nProvider");
    const descriptor = block("action_grid", "test-actions-desc", actionGridData());

    render(
      <I18nProvider>
        <ActionGridBlock block={descriptor} />
      </I18nProvider>,
    );

    expect(screen.getByText("Synchronize all records")).toBeDefined();
    expect(screen.getByText("Download as CSV")).toBeDefined();
  });

  it("renders without flash message", async () => {
    const { ActionGridBlock } = await import("@/base/blocks/ActionGridBlock");
    const { I18nProvider } = await import("@/i18n/I18nProvider");
    const data = actionGridData();
    const descriptor = block("action_grid", "test-actions-no-flash", data);

    render(
      <I18nProvider>
        <ActionGridBlock block={descriptor} />
      </I18nProvider>,
    );

    // No alert rendered when flash is absent
    expect(document.querySelector('[role="alert"]')).toBeNull();
  });

  it("re-shows the alert when a new flash arrives after dismissal", async () => {
    const { ActionGridBlock } = await import("@/base/blocks/ActionGridBlock");
    const { I18nProvider } = await import("@/i18n/I18nProvider");
    const base = actionGridData();

    const descriptor1 = block("action_grid", "ag-flash", {
      ...base,
      flash: { success: true, message: "First done" },
    });
    const { rerender } = render(
      <I18nProvider>
        <ActionGridBlock block={descriptor1} />
      </I18nProvider>,
    );

    expect(screen.getByText("First done")).toBeDefined();

    // Dismiss the first flash.
    fireEvent.click(screen.getByRole("button", { name: "Dismiss" }));
    expect(screen.queryByText("First done")).toBeNull();

    // A new flash for the same block must re-show, not stay suppressed.
    const descriptor2 = block("action_grid", "ag-flash", {
      ...base,
      flash: { success: false, message: "Second failed" },
    });
    rerender(
      <I18nProvider>
        <ActionGridBlock block={descriptor2} />
      </I18nProvider>,
    );

    expect(screen.getByText("Second failed")).toBeDefined();
  });
});

/**
 * A modal target shows content where the reader already is.
 *
 * The regression behind it: `ConfirmationDialog` renders its message as text,
 * so a consumer with something to SHOW had nowhere to put it and pushed markup
 * through the confirmation, which then appeared on screen as its own tags.
 */
describe("ActionGridBlock — modal target", () => {
  // The block registry is module-global: a stand-in registered here would
  // outlive this file and reach whatever runs next.
  let restoreRegistry: (() => void) | null = null;

  afterEach(() => {
    cleanup();
    restoreRegistry?.();
    restoreRegistry = null;
  });

  function guideData() {
    return {
      items: [
        {
          id: "guide",
          label: "Quick guide",
          title: "Quick guide",
          description: "How to build the file",
          icon: "book",
          intent: "secondary" as const,
          target: {
            kind: "modal" as const,
            title: "Quick guide",
            size: "lg" as const,
            blocks: [
              {
                type: "markdown_panel",
                key: "guide-body",
                data: { content: "# Heading\n\nBody text." },
              },
            ],
          },
        },
      ],
    };
  }

  it("keeps the body closed until the action is used", async () => {
    const { ActionGridBlock } = await import("@/base/blocks/ActionGridBlock");
    const { I18nProvider } = await import("@/i18n/I18nProvider");

    render(
      <I18nProvider>
        <ActionGridBlock block={block("action_grid", "guide", guideData())} />
      </I18nProvider>,
    );

    expect(screen.queryByRole("dialog")).toBeNull();
  });

  it("opens a dialog carrying the block, and navigates nowhere", async () => {
    const { ActionGridBlock } = await import("@/base/blocks/ActionGridBlock");
    const { I18nProvider } = await import("@/i18n/I18nProvider");
    const { blockRegistry, registerBlock } = await import("@/engine/registries");

    const previous = blockRegistry.get("markdown_panel");
    restoreRegistry = () => {
      if (previous) blockRegistry.set("markdown_panel", previous);
      else blockRegistry.delete("markdown_panel");
    };

    registerBlock("markdown_panel", ({ block: b }) => (
      <div data-testid="body">{String((b.data as { content: string }).content)}</div>
    ));

    render(
      <I18nProvider>
        <ActionGridBlock block={block("action_grid", "guide", guideData())} />
      </I18nProvider>,
    );

    fireEvent.click(screen.getByRole("button", { name: "Quick guide" }));

    const dialog = await screen.findByRole("dialog");
    expect(dialog).toBeTruthy();
    // The body is rendered by the block registry, not injected as a string —
    // whatever sanitizing that block type applies still applies here.
    expect(screen.getByTestId("body").textContent).toContain("# Heading");
  });
});
