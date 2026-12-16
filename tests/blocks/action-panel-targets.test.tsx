/**
 * A `panel` target opens the editable panel from the surfaces that can say
 * which entity it is about, and is refused where the wire cannot say.
 *
 * A page action has no row, so it opens the inline descriptor of the config. A
 * card has a row id, like a table row. A detail panel section has neither: its
 * identity lives per field, not per section, so the target is refused with a
 * dev diagnostic rather than opening the wrong entity.
 */

import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import "../setup";

import {
  EditablePanelContext,
  type EditablePanelContextValue,
} from "@/base/shell/partials/EditablePanelContext";
import type { CardGridBlockData } from "@/contracts/block-data";

import { block, cardGridData, detailPanelData } from "../helpers";

const PANEL_ACTION = {
  id: "edit",
  label: "Edit",
  intent: "secondary" as const,
  target: { kind: "panel" as const, size: "lg" },
};

function panelContext(open: ReturnType<typeof vi.fn>): EditablePanelContextValue {
  return {
    enabled: true,
    isOpen: false,
    selectedId: null,
    open: open as EditablePanelContextValue["open"],
    close: vi.fn(),
    descriptor: null,
    loading: false,
    saving: false,
    submit: vi.fn(),
    width: 420,
  };
}

describe("a card row action with a panel target", () => {
  afterEach(() => cleanup());

  it("opens the panel for the card's own row", async () => {
    const open = vi.fn();
    const { CardGridBlock } = await import("@/base/blocks/CardGridBlock");
    const { I18nProvider } = await import("@/i18n/I18nProvider");
    const data = { ...cardGridData(), rowActions: [PANEL_ACTION] };

    render(
      <I18nProvider>
        <EditablePanelContext.Provider value={panelContext(open)}>
          <CardGridBlock block={block("card_grid", "c", data as unknown as CardGridBlockData)} />
        </EditablePanelContext.Provider>
      </I18nProvider>,
    );
    fireEvent.click(screen.getAllByTitle("Edit")[0]);

    expect(open).toHaveBeenCalledWith(1, { size: "lg" });
  });
});

describe("a page action with a panel target", () => {
  afterEach(() => cleanup());

  it("opens the panel with no id, for the inline descriptor", async () => {
    const open = vi.fn();
    const { PageActionButton } = await import("@/base/shell/partials/PageActionButton");
    const { I18nProvider } = await import("@/i18n/I18nProvider");

    render(
      <I18nProvider>
        <EditablePanelContext.Provider value={panelContext(open)}>
          <PageActionButton action={PANEL_ACTION} />
        </EditablePanelContext.Provider>
      </I18nProvider>,
    );
    fireEvent.click(screen.getByTestId("action-edit"));

    expect(open).toHaveBeenCalledWith(null, { size: "lg" });
  });
});

describe("a detail panel section action with a panel target", () => {
  let warn: ReturnType<typeof vi.spyOn>;

  beforeEach(() => {
    warn = vi.spyOn(console, "warn").mockImplementation(() => {});
  });

  afterEach(() => {
    warn.mockRestore();
    cleanup();
  });

  it("is refused, and says why, instead of navigating nowhere", async () => {
    const open = vi.fn();
    const { DetailPanelBlock } = await import("@/base/blocks/DetailPanelBlock");
    const { I18nProvider } = await import("@/i18n/I18nProvider");
    const { mockRouter } = await import("../setup");
    mockRouter.get.mockClear();
    const base = detailPanelData();
    const data = { ...base, sections: [{ ...base.sections[0], actions: [PANEL_ACTION] }] };

    render(
      <I18nProvider>
        <EditablePanelContext.Provider value={panelContext(open)}>
          <DetailPanelBlock block={block("detail_panel", "d", data)} />
        </EditablePanelContext.Provider>
      </I18nProvider>,
    );
    fireEvent.click(screen.getByText("Edit"));

    expect(open).not.toHaveBeenCalled();
    expect(mockRouter.get).not.toHaveBeenCalled();
    const ours = warn.mock.calls.filter((call: unknown[]) =>
      String(call[0]).includes("[@middag-io/react] Action"),
    );
    expect(ours).toHaveLength(1);
  });
});
