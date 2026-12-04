import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";

import "../setup";

import { block, denseTableData } from "../helpers";

vi.mock("@/base/shell/partials/InspectorContext", () => ({
  useInspector: () => ({ select: vi.fn(), selectedId: null, enabled: false }),
}));

vi.mock("@/base/hooks/usePolling", () => ({
  usePolling: vi.fn(),
}));

describe("DenseTableBlock", () => {
  afterEach(() => {
    cleanup();
    history.replaceState(null, "", "/");
  });

  it("renders column headers", async () => {
    const { DenseTableBlock } = await import("@/base/blocks/DenseTableBlock");
    const { I18nProvider } = await import("@/i18n/I18nProvider");
    const descriptor = block("dense_table", "test-table", denseTableData());

    render(
      <I18nProvider>
        <DenseTableBlock block={descriptor} />
      </I18nProvider>,
    );

    expect(screen.getByText("Name")).toBeDefined();
    expect(screen.getByText("Email")).toBeDefined();
  });

  it("renders sortable headers as keyboard-operable buttons", async () => {
    const { DenseTableBlock } = await import("@/base/blocks/DenseTableBlock");
    const { I18nProvider } = await import("@/i18n/I18nProvider");
    const descriptor = block("dense_table", "test-table-sortable-header", denseTableData());

    const { container } = render(
      <I18nProvider>
        <DenseTableBlock block={descriptor} />
      </I18nProvider>,
    );

    expect(screen.getByRole("button", { name: /Name/ })).toBeDefined();
    expect(container.querySelector("th[scope='col']")).toBeTruthy();
  });

  it("renders row data", async () => {
    const { DenseTableBlock } = await import("@/base/blocks/DenseTableBlock");
    const { I18nProvider } = await import("@/i18n/I18nProvider");
    const descriptor = block("dense_table", "test-table-rows", denseTableData());

    render(
      <I18nProvider>
        <DenseTableBlock block={descriptor} />
      </I18nProvider>,
    );

    expect(screen.getByText("Alice")).toBeDefined();
    expect(screen.getByText("alice@example.com")).toBeDefined();
  });

  it("renders the column visibility toggle when columns are hideable", async () => {
    const { DenseTableBlock } = await import("@/base/blocks/DenseTableBlock");
    const { I18nProvider } = await import("@/i18n/I18nProvider");
    const descriptor = block("dense_table", "test-table-colvis", denseTableData());

    render(
      <I18nProvider>
        <DenseTableBlock block={descriptor} />
      </I18nProvider>,
    );

    // Toolbar exposes a "Columns" toggle because the default columns are hideable.
    expect(screen.getByLabelText("Columns")).toBeDefined();
  });

  it("renders loading state when meta.loading is true", async () => {
    const { DenseTableBlock } = await import("@/base/blocks/DenseTableBlock");
    const { I18nProvider } = await import("@/i18n/I18nProvider");
    const descriptor = block("dense_table", "test-table-loading", denseTableData(), {
      meta: { loading: true },
    });

    render(
      <I18nProvider>
        <DenseTableBlock block={descriptor} />
      </I18nProvider>,
    );

    // Headers should still be present; rows might show skeleton
    expect(screen.getByText("Name")).toBeDefined();
  });

  it("opens a confirmation dialog for bulk actions that declare confirmation", async () => {
    const { DenseTableBlock } = await import("@/base/blocks/DenseTableBlock");
    const { I18nProvider } = await import("@/i18n/I18nProvider");
    const data = {
      ...denseTableData(),
      bulkActions: [
        {
          id: "archive",
          label: "Archive",
          intent: "secondary" as const,
          target: {
            kind: "request" as const,
            endpoint: "/x/bulk/archive",
            method: "post" as const,
          },
          confirmation: {
            title: "Archive courses",
            message: "Archive the selected courses?",
            intent: "danger" as const,
          },
        },
      ],
    };
    const descriptor = block("dense_table", "test-table-bulk", data);

    render(
      <I18nProvider>
        <DenseTableBlock block={descriptor} />
      </I18nProvider>,
    );

    // Arm the bulk bar by selecting rows (the first checkbox is select-all).
    const checkboxes = screen.getAllByRole("checkbox");
    fireEvent.click(checkboxes[0]);

    // The bulk "Archive" button appears once rows are selected.
    const archiveBtn = await screen.findByRole("button", { name: /Archive/ });
    fireEvent.click(archiveBtn);

    // The confirmation dialog opens instead of dispatching the request silently.
    expect(await screen.findByRole("dialog")).toBeDefined();
    expect(screen.getByText("Archive the selected courses?")).toBeDefined();
  });

  it("sends a cleared filter as an empty value instead of dropping the key", async () => {
    const { DenseTableBlock } = await import("@/base/blocks/DenseTableBlock");
    const { I18nProvider } = await import("@/i18n/I18nProvider");
    const { mockRouter } = await import("../setup");

    const data = {
      ...denseTableData(),
      filters: {
        available: [
          {
            key: "status",
            label: "Status",
            type: "select" as const,
            options: [{ value: "active", label: "Active" }],
          },
        ],
        applied: { status: "active" },
      },
    };

    render(
      <I18nProvider>
        <DenseTableBlock block={block("dense_table", "test-table-filter-clear", data)} />
      </I18nProvider>,
    );

    mockRouter.get.mockClear();
    fireEvent.click(screen.getByRole("button", { name: /Remove filter Status/ }));

    // The request is a partial patch merged onto the query the server already
    // holds. Omitting the key reads as "no opinion" and leaves the old value in
    // place, so the only active filter could never be cleared.
    const params = mockRouter.get.mock.calls[0][1] as Record<string, unknown>;
    expect(params["filter[status]"]).toBe("");
  });

  it("hides the save-as-view control until the contract declares its action", async () => {
    const { DenseTableBlock } = await import("@/base/blocks/DenseTableBlock");
    const { I18nProvider } = await import("@/i18n/I18nProvider");

    const { rerender } = render(
      <I18nProvider>
        <DenseTableBlock block={block("dense_table", "test-table-no-star", denseTableData())} />
      </I18nProvider>,
    );

    // No action, no button — it used to render always, with no onClick at all.
    expect(screen.queryByRole("button", { name: /Save as view/ })).toBeNull();

    const withAction = {
      ...denseTableData(),
      saveViewAction: {
        id: "fav",
        label: "Favorite this view",
        intent: "secondary" as const,
        target: { kind: "request" as const, endpoint: "/x/fav", method: "post" as const },
      },
      saveViewActive: true,
    };
    rerender(
      <I18nProvider>
        <DenseTableBlock block={block("dense_table", "test-table-star", withAction)} />
      </I18nProvider>,
    );

    // The action's own label names the control, and the active state is exposed.
    const star = screen.getByRole("button", { name: "Favorite this view" });
    expect(star.getAttribute("aria-pressed")).toBe("true");
  });

  it("caps a column at maxWidth and keeps the full value in the title", async () => {
    const { DenseTableBlock } = await import("@/base/blocks/DenseTableBlock");
    const { I18nProvider } = await import("@/i18n/I18nProvider");

    const long = "A".repeat(200);
    const base = denseTableData();
    const data = {
      ...base,
      columns: [{ key: "name", label: "Name", maxWidth: 300 }, ...base.columns.slice(1)],
      rows: [{ id: 1, name: long, email: "a@b.c", status: { label: "Active", tone: "success" } }],
    };

    const { container } = render(
      <I18nProvider>
        <DenseTableBlock block={block("dense_table", "test-table-maxwidth", data)} />
      </I18nProvider>,
    );

    const text = container.querySelector("tbody span[title]") as HTMLElement | null;
    expect(text).not.toBeNull();
    // Clipped in CSS, not shortened in the data: the whole value is still here.
    expect(text!.getAttribute("title")).toBe(long);
    expect(text!.textContent).toBe(long);

    // The cap sits on the cell and the text fills it. Held on the text instead,
    // the column still claimed its share of any surplus table width while the
    // clipped value stayed pinned to the cap — a growing gap before the next
    // column, 170px of it at 1920.
    const td = text!.closest("td") as HTMLElement;
    expect(td.style.maxWidth).toBe("300px");
    expect(text!.className).toContain("w-full");
    expect(text!.className).toContain("truncate");

    // The header is bounded too, so the column cannot outgrow the cap.
    const th = container.querySelectorAll("thead th")[0] as HTMLElement;
    expect(th.style.maxWidth).toBe("300px");
  });

  it("keeps sort and filters in the request when paging", async () => {
    const { DenseTableBlock } = await import("@/base/blocks/DenseTableBlock");
    const { I18nProvider } = await import("@/i18n/I18nProvider");
    const { mockRouter } = await import("../setup");

    const data = {
      ...denseTableData(),
      pagination: { page: 1, perPage: 10, total: 30, lastPage: 3 },
      filters: {
        available: [
          {
            key: "status",
            label: "Status",
            type: "select" as const,
            options: [{ value: "active", label: "Active" }],
          },
        ],
        applied: { status: "active" },
      },
    };

    render(
      <I18nProvider>
        <DenseTableBlock block={block("dense_table", "test-table-pager-query", data)} />
      </I18nProvider>,
    );

    mockRouter.get.mockClear();
    fireEvent.click(screen.getByRole("button", { name: "Next page" }));

    const params = mockRouter.get.mock.calls[0][1] as Record<string, unknown>;
    expect(params).toMatchObject({
      page: 2,
      per_page: 10,
      sort: "name",
      direction: "asc",
      "filter[status]": "active",
    });
  });

  it("reloads the contract prop when partialReloadKey is not set", async () => {
    const { DenseTableBlock } = await import("@/base/blocks/DenseTableBlock");
    const { I18nProvider } = await import("@/i18n/I18nProvider");
    const { mockRouter } = await import("../setup");

    const data = {
      ...denseTableData(),
      pagination: { page: 1, perPage: 10, total: 30, lastPage: 3 },
    };

    render(
      <I18nProvider>
        <DenseTableBlock block={block("dense_table", "test-table-reload-default", data)} />
      </I18nProvider>,
    );

    mockRouter.get.mockClear();
    fireEvent.click(screen.getByRole("button", { name: "Next page" }));

    const options = mockRouter.get.mock.calls[0][2] as { only: string[] };
    expect(options.only).toEqual(["contract"]);
  });

  it("reloads the partialReloadKey prop when the block sets it", async () => {
    const { DenseTableBlock } = await import("@/base/blocks/DenseTableBlock");
    const { I18nProvider } = await import("@/i18n/I18nProvider");
    const { mockRouter } = await import("../setup");

    const data = {
      ...denseTableData(),
      pagination: { page: 1, perPage: 10, total: 30, lastPage: 3 },
    };

    render(
      <I18nProvider>
        <DenseTableBlock
          block={block("dense_table", "test-table-reload-custom", data, {
            meta: { partialReloadKey: "tickets" },
          })}
        />
      </I18nProvider>,
    );

    mockRouter.get.mockClear();
    fireEvent.click(screen.getByRole("button", { name: "Next page" }));

    const options = mockRouter.get.mock.calls[0][2] as { only: string[] };
    expect(options.only).toEqual(["tickets"]);
  });

  it("keeps the page's own query params in the request href", async () => {
    const { DenseTableBlock } = await import("@/base/blocks/DenseTableBlock");
    const { I18nProvider } = await import("@/i18n/I18nProvider");
    const { mockRouter } = await import("../setup");

    history.replaceState(null, "", "/people?tab=active&collection=staff&page=1");

    const data = {
      ...denseTableData(),
      pagination: { page: 1, perPage: 10, total: 30, lastPage: 3 },
    };

    render(
      <I18nProvider>
        <DenseTableBlock block={block("dense_table", "test-table-query-href", data)} />
      </I18nProvider>,
    );

    mockRouter.get.mockClear();
    fireEvent.click(screen.getByRole("button", { name: "Next page" }));

    const href = mockRouter.get.mock.calls[0][0] as string;
    const params = mockRouter.get.mock.calls[0][1] as Record<string, unknown>;
    // Inertia builds the final URL from the href plus the data. Passing only
    // the pathname drops page params the table does not govern, so paginating
    // resets ?tab= and ?collection= back to their defaults.
    expect(href).toContain("tab=active");
    expect(href).toContain("collection=staff");
    // The table's own params travel as data, which Inertia merges over the
    // href's query — so the stale page=1 in the URL cannot win over page 2.
    expect(params.page).toBe(2);
  });

  it("replaces the URL's sort with the table's when the sort is set", async () => {
    const { DenseTableBlock } = await import("@/base/blocks/DenseTableBlock");
    const { I18nProvider } = await import("@/i18n/I18nProvider");
    const { mockRouter } = await import("../setup");

    history.replaceState(null, "", "/people?tab=active&sort=name&direction=asc");

    render(
      <I18nProvider>
        <DenseTableBlock block={block("dense_table", "test-table-sort-set", denseTableData())} />
      </I18nProvider>,
    );

    mockRouter.get.mockClear();
    // asc -> desc
    fireEvent.click(screen.getByRole("button", { name: /Name/ }));

    const href = mockRouter.get.mock.calls[0][0] as string;
    const params = mockRouter.get.mock.calls[0][1] as Record<string, unknown>;
    const hrefParams = new URLSearchParams(href.split("?")[1] ?? "");
    expect(params.sort).toBe("name");
    expect(params.direction).toBe("desc");
    expect(hrefParams.has("sort")).toBe(false);
    expect(hrefParams.has("direction")).toBe(false);
    expect(hrefParams.get("tab")).toBe("active");
  });

  it("drops sort and direction from the request when the sort is cleared", async () => {
    const { DenseTableBlock } = await import("@/base/blocks/DenseTableBlock");
    const { I18nProvider } = await import("@/i18n/I18nProvider");
    const { mockRouter } = await import("../setup");

    history.replaceState(null, "", "/people?tab=active&collection=staff&sort=name&direction=desc");

    const data = {
      ...denseTableData(),
      sort: { column: "name" as string | null, direction: "desc" as "asc" | "desc" | null },
    };

    render(
      <I18nProvider>
        <DenseTableBlock block={block("dense_table", "test-table-sort-cleared", data)} />
      </I18nProvider>,
    );

    mockRouter.get.mockClear();
    // desc -> cleared
    fireEvent.click(screen.getByRole("button", { name: /Name/ }));

    const href = mockRouter.get.mock.calls[0][0] as string;
    const params = mockRouter.get.mock.calls[0][1] as Record<string, unknown>;
    const hrefParams = new URLSearchParams(href.split("?")[1] ?? "");
    expect(params).not.toHaveProperty("sort");
    expect(params).not.toHaveProperty("direction");
    expect(hrefParams.has("sort")).toBe(false);
    expect(hrefParams.has("direction")).toBe(false);
    expect(hrefParams.get("tab")).toBe("active");
    expect(hrefParams.get("collection")).toBe("staff");
  });

  it("drops a removed filter and stale table params from the href", async () => {
    const { DenseTableBlock } = await import("@/base/blocks/DenseTableBlock");
    const { I18nProvider } = await import("@/i18n/I18nProvider");
    const { mockRouter } = await import("../setup");

    history.replaceState(
      null,
      "",
      "/people?tab=active&page=3&per_page=25&search=old&filter%5Bstatus%5D=active",
    );

    const data = {
      ...denseTableData(),
      pagination: { page: 1, perPage: 10, total: 30, lastPage: 3 },
    };

    render(
      <I18nProvider>
        <DenseTableBlock block={block("dense_table", "test-table-owned-params", data)} />
      </I18nProvider>,
    );

    mockRouter.get.mockClear();
    fireEvent.click(screen.getByRole("button", { name: "Next page" }));

    const href = mockRouter.get.mock.calls[0][0] as string;
    const hrefParams = new URLSearchParams(href.split("?")[1] ?? "");
    expect(href.startsWith("/people?")).toBe(true);
    expect([...hrefParams.keys()]).toEqual(["tab"]);
  });
});

describe("DenseTableBlock — panel row action", () => {
  afterEach(() => cleanup());

  it("opens the editable panel for the row with the size of the action target", async () => {
    const { DenseTableBlock } = await import("@/base/blocks/DenseTableBlock");
    const { EditablePanelContext } = await import("@/base/shell/partials/EditablePanelContext");
    const { I18nProvider } = await import("@/i18n/I18nProvider");
    const open = vi.fn();
    const data = {
      ...denseTableData(),
      rowActions: [
        {
          id: "edit",
          label: "Edit",
          intent: "secondary" as const,
          target: { kind: "panel" as const, size: "lg" },
        },
      ],
    };

    render(
      <I18nProvider>
        <EditablePanelContext.Provider
          value={{
            enabled: true,
            selectedId: null,
            open,
            close: vi.fn(),
            descriptor: null,
            loading: false,
            saving: false,
            submit: vi.fn(),
            width: 440,
          }}
        >
          <DenseTableBlock block={block("dense_table", "test-table-panel", data)} />
        </EditablePanelContext.Provider>
      </I18nProvider>,
    );

    fireEvent.click(screen.getAllByRole("button", { name: "Edit" })[0]);
    expect(open).toHaveBeenCalledWith(1, { size: "lg" });
  });
});

describe("DenseTableBlock — conditional row actions", () => {
  afterEach(() => cleanup());

  async function renderWith(action: Record<string, unknown>) {
    const { DenseTableBlock } = await import("@/base/blocks/DenseTableBlock");
    const { I18nProvider } = await import("@/i18n/I18nProvider");
    const data = {
      ...denseTableData(),
      rows: [
        { id: 1, name: "Alice", email: "a@example.com", archived: true, why: "Archived" },
        { id: 2, name: "Bob", email: "b@example.com", archived: false, why: "" },
      ],
      rowActions: [
        {
          id: "edit",
          label: "Edit",
          intent: "secondary" as const,
          target: { kind: "link" as const, href: "/people/{id}" },
          ...action,
        },
      ],
    };
    render(
      <I18nProvider>
        <DenseTableBlock block={block("dense_table", "test-table-conditional", data)} />
      </I18nProvider>,
    );
  }

  const archived = { field: "archived", operator: "equals", value: "true" };

  it("hides the action on rows matching visibleWhen negated", async () => {
    await renderWith({ visibleWhen: { field: "archived", operator: "equals", value: "false" } });
    expect(screen.getAllByRole("button", { name: "Edit" })).toHaveLength(1);
  });

  it("disables the action on rows matching disabledWhen", async () => {
    await renderWith({ disabledWhen: archived });
    const buttons = screen.getAllByRole("button", { name: "Edit" });
    expect(buttons).toHaveLength(2);
    expect((buttons[0] as HTMLButtonElement).disabled).toBe(true);
    expect((buttons[1] as HTMLButtonElement).disabled).toBe(false);
  });

  it("disables the action while loadingWhen matches", async () => {
    await renderWith({ loadingWhen: archived });
    const buttons = screen.getAllByRole("button", { name: "Edit" });
    expect((buttons[0] as HTMLButtonElement).disabled).toBe(true);
    expect((buttons[1] as HTMLButtonElement).disabled).toBe(false);
  });

  it("shows the row value named by disabledReasonField as the title of a disabled action", async () => {
    await renderWith({ disabledWhen: archived, disabledReasonField: "why" });
    expect(screen.getAllByTitle("Archived")).toHaveLength(1);
  });

  it("does not read the old disabled_reason_field key", async () => {
    await renderWith({ disabledWhen: archived, disabled_reason_field: "why" });
    expect(screen.queryByTitle("Archived")).toBeNull();
  });

  it("does not read the old snake_case condition keys", async () => {
    await renderWith({ visible_when: archived, disabled_when: archived, loading_when: archived });
    const buttons = screen.getAllByRole("button", { name: "Edit" });
    expect(buttons).toHaveLength(2);
    expect((buttons[0] as HTMLButtonElement).disabled).toBe(false);
  });
});
