/**
 * `Action.capability` is an opaque token the host sets on an action the user
 * may not run. The server is still what refuses it; the client hides it, so a
 * user is not offered a button that will be rejected.
 */

import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it } from "vitest";

import "../setup";

import { block, cardGridData, denseTableData, detailPanelData } from "../helpers";
import { mockUsePage } from "../setup";

const MANAGE = "local/yourplugin:manage";

function withCapabilities(capabilities: string[]) {
  mockUsePage.mockReturnValue({
    props: {
      auth: { id: "1", name: "Test User", capabilities },
      theme: { appearance: "light", strings: {} },
      flash: {},
      locale: "en",
    },
  });
}

function gridData() {
  return {
    items: [
      {
        id: "sync",
        label: "Sync Data",
        title: "Sync Data",
        description: "Synchronise all records",
        intent: "primary" as const,
        target: { kind: "request" as const, endpoint: "/api/sync", method: "post" as const },
      },
      {
        id: "wipe",
        label: "Wipe Data",
        title: "Wipe Data",
        description: "Remove every record",
        intent: "danger" as const,
        capability: MANAGE,
        target: { kind: "request" as const, endpoint: "/api/wipe", method: "post" as const },
      },
    ],
  };
}

async function renderGrid() {
  const { ActionGridBlock } = await import("@/base/blocks/ActionGridBlock");
  const { I18nProvider } = await import("@/i18n/I18nProvider");
  const { AuthProvider } = await import("@/engine/providers/auth");
  render(
    <I18nProvider>
      <AuthProvider>
        <ActionGridBlock block={block("action_grid", "acts", gridData())} />
      </AuthProvider>
    </I18nProvider>,
  );
}

describe("an action grid item gated by a capability", () => {
  beforeEach(() => withCapabilities([]));
  afterEach(() => cleanup());

  it("is hidden when the user does not have the capability", async () => {
    await renderGrid();

    expect(screen.queryAllByText("Wipe Data")).toHaveLength(0);
  });

  it("is shown when the user has it", async () => {
    withCapabilities([MANAGE]);
    await renderGrid();

    expect(screen.queryAllByText("Wipe Data").length).toBeGreaterThan(0);
  });

  it("leaves an item with no capability alone", async () => {
    await renderGrid();

    expect(screen.queryAllByText("Sync Data").length).toBeGreaterThan(0);
  });
});

describe("a row action of a dense table gated by a capability", () => {
  beforeEach(() => withCapabilities([]));
  afterEach(() => cleanup());

  async function renderTable() {
    const { DenseTableBlock } = await import("@/base/blocks/DenseTableBlock");
    const { I18nProvider } = await import("@/i18n/I18nProvider");
    const { AuthProvider } = await import("@/engine/providers/auth");
    const data = {
      ...denseTableData(),
      rowActions: [
        {
          id: "view",
          label: "View",
          intent: "secondary" as const,
          target: { kind: "link" as const, href: "/i/{id}" },
        },
        {
          id: "wipe",
          label: "Wipe",
          intent: "danger" as const,
          capability: MANAGE,
          target: { kind: "link" as const, href: "/i/{id}/wipe" },
        },
      ],
    };
    render(
      <I18nProvider>
        <AuthProvider>
          <DenseTableBlock block={block("dense_table", "t", data)} />
        </AuthProvider>
      </I18nProvider>,
    );
  }

  it("is hidden when the user does not have the capability", async () => {
    await renderTable();

    expect(screen.queryAllByTestId("row-action-wipe")).toHaveLength(0);
  });

  it("is shown when the user has it", async () => {
    withCapabilities([MANAGE]);
    await renderTable();

    expect(screen.queryAllByTestId("row-action-wipe").length).toBeGreaterThan(0);
  });

  it("leaves a row action with no capability alone", async () => {
    await renderTable();

    expect(screen.queryAllByTestId("row-action-view").length).toBeGreaterThan(0);
  });
});

describe("a detail panel section action gated by a capability", () => {
  beforeEach(() => withCapabilities([]));
  afterEach(() => cleanup());

  async function renderPanel() {
    const { DetailPanelBlock } = await import("@/base/blocks/DetailPanelBlock");
    const { I18nProvider } = await import("@/i18n/I18nProvider");
    const { AuthProvider } = await import("@/engine/providers/auth");
    const base = detailPanelData();
    const data = {
      ...base,
      sections: [
        {
          ...base.sections[0],
          actions: [
            {
              id: "open",
              label: "Open Item",
              intent: "secondary" as const,
              target: { kind: "link" as const, href: "/i/1" },
            },
            {
              id: "wipe",
              label: "Wipe Item",
              intent: "danger" as const,
              capability: MANAGE,
              target: { kind: "link" as const, href: "/i/1/wipe" },
            },
          ],
        },
      ],
    };
    render(
      <I18nProvider>
        <AuthProvider>
          <DetailPanelBlock block={block("detail_panel", "d", data)} />
        </AuthProvider>
      </I18nProvider>,
    );
  }

  it("is hidden when the user does not have the capability", async () => {
    await renderPanel();

    expect(screen.queryAllByText("Wipe Item")).toHaveLength(0);
  });

  it("is shown when the user has it", async () => {
    withCapabilities([MANAGE]);
    await renderPanel();

    expect(screen.queryAllByText("Wipe Item").length).toBeGreaterThan(0);
  });

  it("leaves a section action with no capability alone", async () => {
    await renderPanel();

    expect(screen.queryAllByText("Open Item").length).toBeGreaterThan(0);
  });
});

describe("a card grid row action gated by a capability", () => {
  beforeEach(() => withCapabilities([]));
  afterEach(() => cleanup());

  async function renderCards() {
    const { CardGridBlock } = await import("@/base/blocks/CardGridBlock");
    const { I18nProvider } = await import("@/i18n/I18nProvider");
    const { AuthProvider } = await import("@/engine/providers/auth");
    const data = {
      ...cardGridData(),
      rowActions: [
        {
          id: "open",
          label: "Open Card",
          intent: "secondary" as const,
          target: { kind: "link" as const, href: "/i/{id}" },
        },
        {
          id: "wipe",
          label: "Wipe Card",
          intent: "danger" as const,
          capability: MANAGE,
          target: { kind: "link" as const, href: "/i/{id}/wipe" },
        },
      ],
    };
    render(
      <I18nProvider>
        <AuthProvider>
          <CardGridBlock block={block("card_grid", "c", data)} />
        </AuthProvider>
      </I18nProvider>,
    );
  }

  // A card row action renders as an icon-only ghost button, so its accessible
  // name is its aria-label, not its text.
  const wipeCards = () => screen.queryAllByRole("button", { name: "Wipe Card" });

  it("is hidden when the user does not have the capability", async () => {
    await renderCards();

    expect(wipeCards()).toHaveLength(0);
  });

  it("is shown when the user has it", async () => {
    withCapabilities([MANAGE]);
    await renderCards();

    expect(wipeCards().length).toBeGreaterThan(0);
  });

  it("leaves a card action with no capability alone", async () => {
    await renderCards();

    expect(screen.queryAllByRole("button", { name: "Open Card" }).length).toBeGreaterThan(0);
  });
});

describe("a page action gated by a capability", () => {
  afterEach(() => cleanup());

  async function renderShell(capabilities: string[]) {
    const { BasicShell } = await import("@/base/shell/BasicShell");
    const { I18nProvider } = await import("@/i18n/I18nProvider");
    const { AuthProvider } = await import("@/engine/providers/auth");
    mockUsePage.mockReturnValue({
      props: {
        auth: { id: "1", name: "Test User", capabilities },
        theme: { appearance: "light", strings: {} },
        flash: {},
        locale: "en",
        scope: {},
        navigation: { tree: [], activeKey: "", footer: [] },
        contract: {
          page: {
            actions: [
              { id: "open", label: "Open Page", href: "/p/1" },
              { id: "wipe", label: "Wipe Page", capability: MANAGE, href: "/p/1/wipe" },
            ],
          },
        },
      },
      url: "/p/1",
    });
    render(
      <I18nProvider>
        <AuthProvider>
          <BasicShell>
            <div>content</div>
          </BasicShell>
        </AuthProvider>
      </I18nProvider>,
    );
  }

  it("is hidden when the user does not have the capability", async () => {
    await renderShell([]);

    expect(screen.queryAllByTestId("action-wipe")).toHaveLength(0);
  });

  it("is shown when the user has it", async () => {
    await renderShell([MANAGE]);

    expect(screen.queryAllByTestId("action-wipe").length).toBeGreaterThan(0);
  });

  it("leaves a page action with no capability alone", async () => {
    await renderShell([]);

    expect(screen.queryAllByTestId("action-open").length).toBeGreaterThan(0);
  });
});

describe("a block rendered outside AuthProvider", () => {
  beforeEach(() => withCapabilities([]));
  afterEach(() => cleanup());

  // Gating must not make AuthProvider mandatory: a host that never opted into
  // it kept working before and keeps working now, with no gating at all. The
  // server is still what refuses the action.
  it("renders without throwing, and gates nothing", async () => {
    const { ActionGridBlock } = await import("@/base/blocks/ActionGridBlock");
    const { I18nProvider } = await import("@/i18n/I18nProvider");

    render(
      <I18nProvider>
        <ActionGridBlock block={block("action_grid", "acts", gridData())} />
      </I18nProvider>,
    );

    expect(screen.queryAllByText("Wipe Data").length).toBeGreaterThan(0);
  });
});

describe("a bulk action of a dense table gated by a capability", () => {
  beforeEach(() => withCapabilities([]));
  afterEach(() => cleanup());

  async function renderAndSelectRows(capabilities: string[]) {
    withCapabilities(capabilities);
    const { DenseTableBlock } = await import("@/base/blocks/DenseTableBlock");
    const { I18nProvider } = await import("@/i18n/I18nProvider");
    const { AuthProvider } = await import("@/engine/providers/auth");
    const data = {
      ...denseTableData(),
      bulkActions: [
        {
          id: "archive",
          label: "Archive",
          intent: "secondary" as const,
          target: { kind: "request" as const, endpoint: "/x/archive", method: "post" as const },
        },
        {
          id: "wipe",
          label: "Wipe",
          intent: "danger" as const,
          capability: MANAGE,
          target: { kind: "request" as const, endpoint: "/x/wipe", method: "post" as const },
        },
      ],
    };
    render(
      <I18nProvider>
        <AuthProvider>
          <DenseTableBlock block={block("dense_table", "bulk", data)} />
        </AuthProvider>
      </I18nProvider>,
    );
    // The first checkbox is select-all; it arms the bulk bar.
    fireEvent.click(screen.getAllByRole("checkbox")[0]);
  }

  it("is hidden when the user does not have the capability", async () => {
    await renderAndSelectRows([]);

    expect(await screen.findByRole("button", { name: /Archive/ })).toBeDefined();
    expect(screen.queryAllByRole("button", { name: /Wipe/ })).toHaveLength(0);
  });

  it("is shown when the user has it", async () => {
    await renderAndSelectRows([MANAGE]);

    expect(await screen.findByRole("button", { name: /Wipe/ })).toBeDefined();
  });
});
