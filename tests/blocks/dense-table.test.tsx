import { act, cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";

import "../setup";

import { block, denseTableData } from "../helpers";

vi.mock("@/base/context/InspectorContext", () => ({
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

  it("formats a column by format and formatOptions; a variant or timestampFormat wins", async () => {
    const { DenseTableBlock } = await import("@/base/blocks/DenseTableBlock");
    const { I18nProvider } = await import("@/i18n/I18nProvider");
    const descriptor = block("dense_table", "test-table-format", {
      ...denseTableData(),
      columns: [
        { key: "name", label: "Name" },
        {
          key: "price",
          label: "Price",
          format: "currency",
          formatOptions: { currency: "USD", decimals: 2 },
        },
        { key: "qty", label: "Qty", format: "number", formatOptions: { unknown: true } },
        { key: "seen", label: "Seen", format: "date", timestampFormat: "relative" },
      ],
      rows: [{ id: 1, name: "Alice", price: 1234.5, qty: 7, seen: "2026-12-11T13:00:00Z" }],
    } as never);

    render(
      <I18nProvider>
        <DenseTableBlock block={descriptor} />
      </I18nProvider>,
    );

    expect(screen.getByText("$1,234.50")).toBeDefined();
    // Unknown option: the raw value as plain text.
    expect(screen.getByText("7")).toBeDefined();
    // timestampFormat wins over format: no medium date string.
    expect(
      screen.queryByText(
        new Intl.DateTimeFormat("en", { dateStyle: "medium" }).format(
          new Date("2026-12-11T13:00:00Z"),
        ),
      ),
    ).toBeNull();
  });

  it("links each row to the address of rowHref, except a row that lacks the field", async () => {
    const { DenseTableBlock } = await import("@/base/blocks/DenseTableBlock");
    const { I18nProvider } = await import("@/i18n/I18nProvider");
    const descriptor = block("dense_table", "test-table-row-href", {
      ...denseTableData(),
      columns: [{ key: "name", label: "Name" }],
      rows: [
        { id: 1, name: "Alice", url: "/users/1" },
        { id: 2, name: "Bob" },
      ],
      rowHref: "{url}",
    } as never);

    render(
      <I18nProvider>
        <DenseTableBlock block={descriptor} />
      </I18nProvider>,
    );

    expect(screen.getByRole("link", { name: "Open Alice" }).getAttribute("href")).toBe("/users/1");
    expect(screen.queryByRole("link", { name: "Open Bob" })).toBeNull();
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

  it.each(["post", "delete"] as const)(
    "sends the selection of a %s bulk action, and loads the table again",
    async (method) => {
      const { DenseTableBlock } = await import("@/base/blocks/DenseTableBlock");
      const { I18nProvider } = await import("@/i18n/I18nProvider");
      const { mockRouter } = await import("../setup");
      mockRouter.visit.mockClear();
      const target = { kind: "request" as const, endpoint: "/x/bulk", method };
      const data = {
        ...denseTableData(),
        bulkActions: [{ id: "go", label: "Archive", intent: "secondary" as const, target }],
      };

      render(
        <I18nProvider>
          <DenseTableBlock block={block("dense_table", `test-table-bulk-${method}`, data)} />
        </I18nProvider>,
      );
      fireEvent.click(screen.getAllByRole("checkbox")[0]);
      fireEvent.click(await screen.findByRole("button", { name: /Archive/ }));

      expect(mockRouter.visit).toHaveBeenCalledExactlyOnceWith("/x/bulk", {
        method,
        data: { ids: expect.arrayContaining([expect.any(String)]) },
        preserveState: true,
        only: ["contract", "flash", "errors"],
      });
    },
  );

  it("refuses a panel bulk action and sends nothing, instead of reloading the page", async () => {
    const { DenseTableBlock } = await import("@/base/blocks/DenseTableBlock");
    const { I18nProvider } = await import("@/i18n/I18nProvider");
    const { mockRouter } = await import("../setup");
    mockRouter.visit.mockClear();
    const warn = vi.spyOn(console, "warn").mockImplementation(() => {});

    const data = {
      ...denseTableData(),
      bulkActions: [
        {
          id: "edit",
          label: "Archive",
          intent: "secondary" as const,
          target: { kind: "panel" as const },
        },
      ],
    };

    render(
      <I18nProvider>
        <DenseTableBlock block={block("dense_table", "test-table-bulk-panel", data)} />
      </I18nProvider>,
    );

    fireEvent.click(screen.getAllByRole("checkbox")[0]);
    fireEvent.click(await screen.findByRole("button", { name: /Archive/ }));

    // A `panel` target resolves to an empty url. It used to fall through to
    // `router.visit("")`, which reloads the page and reads as a dead click.
    expect(mockRouter.visit).not.toHaveBeenCalled();
    const ours = warn.mock.calls.filter((call: unknown[]) =>
      String(call[0]).includes("[@middag-io/react] Action"),
    );
    expect(ours).toHaveLength(1);
    expect(String(ours[0]?.[0])).toContain("a table bulk action");

    warn.mockRestore();
  });

  it("opens the modal of a modal bulk action", async () => {
    const { DenseTableBlock } = await import("@/base/blocks/DenseTableBlock");
    const { I18nProvider } = await import("@/i18n/I18nProvider");
    const { mockRouter } = await import("../setup");
    mockRouter.visit.mockClear();

    const data = {
      ...denseTableData(),
      bulkActions: [
        {
          id: "report",
          label: "Archive",
          intent: "secondary" as const,
          target: {
            kind: "modal" as const,
            title: "Bulk report",
            blocks: [{ type: "markdown_panel", key: "body", data: { content: "# Selected rows" } }],
          },
        },
      ],
    };

    render(
      <I18nProvider>
        <DenseTableBlock block={block("dense_table", "test-table-bulk-modal", data)} />
      </I18nProvider>,
    );

    fireEvent.click(screen.getAllByRole("checkbox")[0]);
    fireEvent.click(await screen.findByRole("button", { name: /Archive/ }));

    expect(await screen.findByRole("dialog")).toBeDefined();
    expect(mockRouter.visit).not.toHaveBeenCalled();
  });

  it("refuses a panel save-view action and sends nothing", async () => {
    const { DenseTableBlock } = await import("@/base/blocks/DenseTableBlock");
    const { I18nProvider } = await import("@/i18n/I18nProvider");
    const { mockRouter } = await import("../setup");
    mockRouter.visit.mockClear();
    const warn = vi.spyOn(console, "warn").mockImplementation(() => {});

    const data = {
      ...denseTableData(),
      saveViewAction: {
        id: "fav",
        label: "Favorite this view",
        intent: "secondary" as const,
        target: { kind: "panel" as const },
      },
    };

    render(
      <I18nProvider>
        <DenseTableBlock block={block("dense_table", "test-table-star-panel", data)} />
      </I18nProvider>,
    );

    fireEvent.click(screen.getByRole("button", { name: "Favorite this view" }));

    expect(mockRouter.visit).not.toHaveBeenCalled();
    const ours = warn.mock.calls.filter((call: unknown[]) =>
      String(call[0]).includes("[@middag-io/react] Action"),
    );
    expect(ours).toHaveLength(1);
    expect(String(ours[0]?.[0])).toContain("a table save-view action");

    warn.mockRestore();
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

  it("pages under the block key and keeps sort, filters and the host's params", async () => {
    const { DenseTableBlock } = await import("@/base/blocks/DenseTableBlock");
    const { I18nProvider } = await import("@/i18n/I18nProvider");
    const { mockRouter } = await import("../setup");

    history.replaceState(null, "", "/admin.php?page=acme&route=%2Ftickets");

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
        <DenseTableBlock block={block("dense_table", "tickets", data)} />
      </I18nProvider>,
    );

    mockRouter.visit.mockClear();
    fireEvent.click(screen.getByRole("button", { name: "Next page" }));

    const [href, options] = mockRouter.visit.mock.calls[0] as [string, Record<string, unknown>];
    expect(href.startsWith("/admin.php?page=acme&route=%2Ftickets&")).toBe(true);
    const query = new URLSearchParams(href.split("?")[1]);
    expect(Object.fromEntries(query)).toEqual({
      page: "acme",
      route: "/tickets",
      "tickets[page]": "2",
      "tickets[per_page]": "10",
      "tickets[sort]": "name",
      "tickets[direction]": "asc",
      "tickets[filter][status]": "active",
    });
    expect(options).toMatchObject({ method: "get", preserveState: true, preserveScroll: true });
    expect(options.replace).not.toBe(true);
    expect(mockRouter.get).not.toHaveBeenCalled();
  });

  it("sorts from the header under the block key, back on page 1", async () => {
    const { DenseTableBlock } = await import("@/base/blocks/DenseTableBlock");
    const { I18nProvider } = await import("@/i18n/I18nProvider");
    const { mockRouter } = await import("../setup");

    history.replaceState(null, "", "/admin.php?page=acme&route=%2Ftickets&tickets%5Bpage%5D=2");

    const data = {
      ...denseTableData(),
      pagination: { page: 2, perPage: 10, total: 30, lastPage: 3 },
    };

    render(
      <I18nProvider>
        <DenseTableBlock block={block("dense_table", "tickets", data)} />
      </I18nProvider>,
    );

    mockRouter.visit.mockClear();
    // asc -> desc
    fireEvent.click(screen.getByRole("button", { name: /Name/ }));

    const query = new URLSearchParams((mockRouter.visit.mock.calls[0][0] as string).split("?")[1]);
    expect(query.get("tickets[sort]")).toBe("name");
    expect(query.get("tickets[direction]")).toBe("desc");
    expect(query.getAll("tickets[page]")).toEqual(["1"]);
    expect(query.getAll("page")).toEqual(["acme"]);
    expect(query.has("sort")).toBe(false);
    expect(query.has("direction")).toBe(false);
  });

  it("removes a cleared filter from the URL instead of sending it empty", async () => {
    const { DenseTableBlock } = await import("@/base/blocks/DenseTableBlock");
    const { I18nProvider } = await import("@/i18n/I18nProvider");
    const { mockRouter } = await import("../setup");

    history.replaceState(
      null,
      "",
      "/admin.php?page=acme&tickets%5Bfilter%5D%5Bstatus%5D=active&tickets%5Bpage%5D=2",
    );

    const data = {
      ...denseTableData(),
      pagination: { page: 2, perPage: 10, total: 30, lastPage: 3 },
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
        <DenseTableBlock block={block("dense_table", "tickets", data)} />
      </I18nProvider>,
    );

    mockRouter.visit.mockClear();
    fireEvent.click(screen.getByRole("button", { name: /Remove filter Status/ }));

    // The table rewrites its whole `tickets[...]` set from the current state, so
    // an absent filter is unset: no empty `tickets[filter][status]=` is needed.
    const href = mockRouter.visit.mock.calls[0][0] as string;
    const query = new URLSearchParams(href.split("?")[1]);
    expect([...query.keys()]).toEqual([
      "page",
      "tickets[page]",
      "tickets[per_page]",
      "tickets[sort]",
      "tickets[direction]",
    ]);
    expect(query.get("tickets[page]")).toBe("1");
  });

  it("writes the typed search once per debounce, then replaces it within the window", async () => {
    const { DenseTableBlock } = await import("@/base/blocks/DenseTableBlock");
    const { I18nProvider } = await import("@/i18n/I18nProvider");
    const { mockRouter } = await import("../setup");

    vi.useFakeTimers();
    try {
      history.replaceState(null, "", "/admin.php?page=acme&route=%2Ftickets");
      render(
        <I18nProvider>
          <DenseTableBlock block={block("dense_table", "tickets", denseTableData())} />
        </I18nProvider>,
      );
      mockRouter.visit.mockClear();

      const input = screen.getByPlaceholderText("Search…");
      for (const value of ["l", "la", "lat"]) {
        fireEvent.change(input, { target: { value } });
        act(() => vi.advanceTimersByTime(100));
      }
      act(() => vi.advanceTimersByTime(300));
      // One write for the burst of keys, as a new history entry.
      expect(mockRouter.visit).toHaveBeenCalledTimes(1);
      let [href, options] = mockRouter.visit.mock.calls[0] as [string, Record<string, unknown>];
      let query = new URLSearchParams(href.split("?")[1]);
      expect(query.get("tickets[search]")).toBe("lat");
      expect(query.get("tickets[page]")).toBe("1");
      expect(query.has("search")).toBe(false);
      expect(query.getAll("page")).toEqual(["acme"]);
      expect(options.replace).not.toBe(true);

      // The replace window opens on commit: an entry that was never created
      // cannot be replaced, and a push cancelled in flight creates none.
      act(() => {
        (options as { onSuccess?: () => void }).onSuccess?.();
      });

      fireEvent.change(input, { target: { value: "late" } });
      act(() => vi.advanceTimersByTime(300));
      expect(mockRouter.visit).toHaveBeenCalledTimes(2);
      [href, options] = mockRouter.visit.mock.calls[1] as [string, Record<string, unknown>];
      query = new URLSearchParams(href.split("?")[1]);
      expect(query.get("tickets[search]")).toBe("late");
      expect(options.replace).toBe(true);
      // The box keeps what was typed.
      expect((input as HTMLInputElement).value).toBe("late");
    } finally {
      vi.useRealTimers();
    }
  });

  it("re-reads the search box from the URL on back", async () => {
    const { DenseTableBlock } = await import("@/base/blocks/DenseTableBlock");
    const { I18nProvider } = await import("@/i18n/I18nProvider");

    history.replaceState(null, "", "/admin.php?page=acme&tickets%5Bsearch%5D=late");
    render(
      <I18nProvider>
        <DenseTableBlock block={block("dense_table", "tickets", denseTableData())} />
      </I18nProvider>,
    );
    const input = screen.getByPlaceholderText("Search…") as HTMLInputElement;
    expect(input.value).toBe("late");

    act(() => {
      history.pushState(null, "", "/admin.php?page=acme&tickets%5Bsearch%5D=early");
      window.dispatchEvent(new PopStateEvent("popstate"));
    });
    expect(input.value).toBe("early");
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

    mockRouter.visit.mockClear();
    fireEvent.click(screen.getByRole("button", { name: "Next page" }));

    const options = mockRouter.visit.mock.calls[0][1] as { only: string[] };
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

    mockRouter.visit.mockClear();
    fireEvent.click(screen.getByRole("button", { name: "Next page" }));

    const options = mockRouter.visit.mock.calls[0][1] as { only: string[] };
    expect(options.only).toEqual(["tickets"]);
  });
});

describe("DenseTableBlock — panel row action", () => {
  afterEach(() => cleanup());

  it("opens the editable panel for the row with the size of the action target", async () => {
    const { DenseTableBlock } = await import("@/base/blocks/DenseTableBlock");
    const { EditablePanelContext } = await import("@/base/context/EditablePanelContext");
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
            isOpen: true,
            selectedId: null,
            selectedType: null,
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
    expect(open).toHaveBeenCalledWith({ id: 1 }, { size: "lg", source: undefined });
  });

  /**
   * Row actions are declared once per table, so an `entity` on a row action is
   * the same record on every row — that is what the server asked for (UI-006).
   * A row action that is about its own row leaves `entity` out, which is the
   * test above.
   */
  it("opens the record the target names, from every row, not the row's own", async () => {
    const { DenseTableBlock } = await import("@/base/blocks/DenseTableBlock");
    const { EditablePanelContext } = await import("@/base/context/EditablePanelContext");
    const { I18nProvider } = await import("@/i18n/I18nProvider");
    const open = vi.fn();
    const data = {
      ...denseTableData(),
      rowActions: [
        {
          id: "edit",
          label: "Edit",
          intent: "secondary" as const,
          target: {
            kind: "panel" as const,
            size: "lg",
            entity: { type: "project", id: 99 },
          },
        },
      ],
    };

    render(
      <I18nProvider>
        <EditablePanelContext.Provider
          value={{
            enabled: true,
            isOpen: true,
            selectedId: null,
            selectedType: null,
            open,
            close: vi.fn(),
            descriptor: null,
            loading: false,
            saving: false,
            submit: vi.fn(),
            width: 440,
          }}
        >
          <DenseTableBlock block={block("dense_table", "test-table-panel-entity", data)} />
        </EditablePanelContext.Provider>
      </I18nProvider>,
    );

    const buttons = screen.getAllByRole("button", { name: "Edit" });
    expect(buttons).toHaveLength(2);

    // Row 1 (id 1) and row 2 (id 2) both open the record the target names.
    fireEvent.click(buttons[0]);
    fireEvent.click(buttons[1]);

    expect(open).toHaveBeenCalledTimes(2);
    for (const call of open.mock.calls) {
      expect(call[0]).toEqual({ type: "project", id: 99 });
    }
  });

  /**
   * The target's own URLs are interpolated with the row that drew the action,
   * as `link` and `request` targets are there — except `{id}`, which names the
   * record and is filled by the panel, after the record is decided.
   */
  it("fills {field} of the target's URLs from the row and leaves {id} alone", async () => {
    const { DenseTableBlock } = await import("@/base/blocks/DenseTableBlock");
    const { EditablePanelContext } = await import("@/base/context/EditablePanelContext");
    const { I18nProvider } = await import("@/i18n/I18nProvider");
    const open = vi.fn();
    const data = {
      ...denseTableData(),
      rowActions: [
        {
          id: "edit",
          label: "Edit",
          intent: "secondary" as const,
          target: {
            kind: "panel" as const,
            endpoint: "/people/{name}/{id}/edit",
            submitEndpoint: "/people/{name}/{id}",
            submitMethod: "patch" as const,
          },
        },
      ],
    };

    render(
      <I18nProvider>
        <EditablePanelContext.Provider
          value={{
            enabled: true,
            isOpen: true,
            selectedId: null,
            selectedType: null,
            open,
            close: vi.fn(),
            descriptor: null,
            loading: false,
            saving: false,
            submit: vi.fn(),
            width: 440,
          }}
        >
          <DenseTableBlock block={block("dense_table", "test-table-panel-urls", data)} />
        </EditablePanelContext.Provider>
      </I18nProvider>,
    );

    fireEvent.click(screen.getAllByRole("button", { name: "Edit" })[1]);

    expect(open).toHaveBeenCalledWith(
      { id: 2 },
      {
        size: undefined,
        source: {
          endpoint: "/people/Bob/{id}/edit",
          submitEndpoint: "/people/Bob/{id}",
          submitMethod: "patch",
        },
      },
    );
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
