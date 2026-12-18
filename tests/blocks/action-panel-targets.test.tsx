/**
 * Which record a `panel` target opens, per surface (UI-006).
 *
 * The order is one helper, `panelRecordOf`, and these tests pin it from the
 * outside: the record the target names wins on every surface; otherwise the
 * surface's own identity — a card id, a row key — is used; otherwise the panel
 * opens with no record, as a fixed resource.
 *
 * A detail panel section used to be refused outright: its identity lives per
 * field, and that field often points at another record. Now the server can put
 * the record on the action, and a section action with no record opens the fixed
 * resource like any other surface without one.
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

/** The same action, naming the record it opens. */
const PANEL_ACTION_WITH_RECORD = {
  ...PANEL_ACTION,
  target: { ...PANEL_ACTION.target, entity: { type: "task", id: 42 } },
};

/** The same action, carrying its own URLs. */
const PANEL_ACTION_WITH_URLS = {
  ...PANEL_ACTION,
  target: {
    ...PANEL_ACTION.target,
    endpoint: "/tasks/new",
    submitEndpoint: "/tasks",
    submitMethod: "post" as const,
  },
};

function panelContext(open: ReturnType<typeof vi.fn>): EditablePanelContextValue {
  return {
    enabled: true,
    isOpen: false,
    selectedId: null,
    selectedType: null,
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

  async function renderCard(action: typeof PANEL_ACTION, open: ReturnType<typeof vi.fn>) {
    const { CardGridBlock } = await import("@/base/blocks/CardGridBlock");
    const { I18nProvider } = await import("@/i18n/I18nProvider");
    const data = { ...cardGridData(), rowActions: [action] };

    render(
      <I18nProvider>
        <EditablePanelContext.Provider value={panelContext(open)}>
          <CardGridBlock block={block("card_grid", "c", data as unknown as CardGridBlockData)} />
        </EditablePanelContext.Provider>
      </I18nProvider>,
    );
    fireEvent.click(screen.getAllByRole("button", { name: "Edit" })[0]);
  }

  it("opens the panel for the card's own row", async () => {
    const open = vi.fn();
    await renderCard(PANEL_ACTION, open);

    expect(open).toHaveBeenCalledWith({ id: 1 }, { size: "lg", source: undefined });
  });

  it("opens the record the target names, not the card's own", async () => {
    const open = vi.fn();
    await renderCard(PANEL_ACTION_WITH_RECORD, open);

    expect(open).toHaveBeenCalledWith({ type: "task", id: 42 }, { size: "lg", source: undefined });
  });

  it("carries the target's own URLs to the opening", async () => {
    const open = vi.fn();
    await renderCard(PANEL_ACTION_WITH_URLS, open);

    expect(open).toHaveBeenCalledWith(
      { id: 1 },
      {
        size: "lg",
        source: { endpoint: "/tasks/new", submitEndpoint: "/tasks", submitMethod: "post" },
      },
    );
  });
});

describe("a page action with a panel target", () => {
  afterEach(() => cleanup());

  async function renderPageAction(action: typeof PANEL_ACTION, open: ReturnType<typeof vi.fn>) {
    const { PageActionButton } = await import("@/base/shell/partials/PageActionButton");
    const { I18nProvider } = await import("@/i18n/I18nProvider");

    render(
      <I18nProvider>
        <EditablePanelContext.Provider value={panelContext(open)}>
          <PageActionButton action={action} />
        </EditablePanelContext.Provider>
      </I18nProvider>,
    );
    fireEvent.click(screen.getByTestId("action-edit"));
  }

  it("opens with no record: a page action is not about one", async () => {
    const open = vi.fn();
    await renderPageAction(PANEL_ACTION, open);

    expect(open).toHaveBeenCalledWith(null, { size: "lg", source: undefined });
  });

  it("opens the record the target names", async () => {
    const open = vi.fn();
    await renderPageAction(PANEL_ACTION_WITH_RECORD, open);

    expect(open).toHaveBeenCalledWith({ type: "task", id: 42 }, { size: "lg", source: undefined });
  });

  it("opens a fixed resource from the URLs the target carries", async () => {
    const open = vi.fn();
    await renderPageAction(PANEL_ACTION_WITH_URLS, open);

    expect(open).toHaveBeenCalledWith(null, {
      size: "lg",
      source: { endpoint: "/tasks/new", submitEndpoint: "/tasks", submitMethod: "post" },
    });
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

  async function renderSection(action: typeof PANEL_ACTION, open: ReturnType<typeof vi.fn>) {
    const { DetailPanelBlock } = await import("@/base/blocks/DetailPanelBlock");
    const { I18nProvider } = await import("@/i18n/I18nProvider");
    const base = detailPanelData();
    const data = { ...base, sections: [{ ...base.sections[0], actions: [action] }] };

    render(
      <I18nProvider>
        <EditablePanelContext.Provider value={panelContext(open)}>
          <DetailPanelBlock block={block("detail_panel", "d", data)} />
        </EditablePanelContext.Provider>
      </I18nProvider>,
    );
    fireEvent.click(screen.getByText("Edit"));
  }

  it("opens the record the target names — the gap UI-006 closes", async () => {
    const open = vi.fn();
    const { mockRouter } = await import("../setup");
    mockRouter.get.mockClear();

    await renderSection(PANEL_ACTION_WITH_RECORD, open);

    expect(open).toHaveBeenCalledWith({ type: "task", id: 42 }, { size: "lg", source: undefined });
    expect(mockRouter.get).not.toHaveBeenCalled();
    expect(warn).not.toHaveBeenCalled();
  });

  it("opens a fixed resource when the target names no record", async () => {
    const open = vi.fn();
    const { mockRouter } = await import("../setup");
    mockRouter.get.mockClear();

    await renderSection(PANEL_ACTION, open);

    // A section has no identity of its own, so there is nothing to fall back
    // to — and the provider, not the surface, decides whether the URLs of this
    // opening can do without an id.
    expect(open).toHaveBeenCalledWith(null, { size: "lg", source: undefined });
    expect(mockRouter.get).not.toHaveBeenCalled();
  });
});

describe("a panel target with no panel mounted", () => {
  let warn: ReturnType<typeof vi.spyOn>;

  beforeEach(() => {
    warn = vi.spyOn(console, "warn").mockImplementation(() => {});
  });

  afterEach(() => {
    warn.mockRestore();
    cleanup();
  });

  it("says so instead of going quiet", async () => {
    const open = vi.fn();
    const { PageActionButton } = await import("@/base/shell/partials/PageActionButton");
    const { I18nProvider } = await import("@/i18n/I18nProvider");

    render(
      <I18nProvider>
        <EditablePanelContext.Provider value={{ ...panelContext(open), enabled: false }}>
          <PageActionButton action={PANEL_ACTION} />
        </EditablePanelContext.Provider>
      </I18nProvider>,
    );
    fireEvent.click(screen.getByTestId("action-edit"));

    expect(open).not.toHaveBeenCalled();
    const ours = warn.mock.calls.filter((call: unknown[]) =>
      String(call[0]).includes("[@middag-io/react] Action"),
    );
    expect(ours).toHaveLength(1);
  });
});
