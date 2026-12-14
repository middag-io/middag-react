/**
 * DenseTableBlock keeps a server-mode table's state in the query string under
 * its block key: `<key>[page]`, `<key>[per_page]`, `<key>[sort]`,
 * `<key>[direction]`, `<key>[search]` and `<key>[filter][<field>]`. Every other
 * parameter of the page URL belongs to the host and stays as it is.
 *
 * DataTable is stubbed here so each test drives the block's `onParamChange`
 * with the exact change a toolbar, pager or filter would emit.
 */
import { act, cleanup, render } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import type { DataTableParamChange } from "@/base/partials/DataTable/types";

import { block, denseTableData } from "../helpers";
import { mockRouter } from "../setup";

interface StubProps {
  onParamChange?: (change: DataTableParamChange) => void;
  searchValue?: string;
  clientSide?: boolean;
}

const tables = new Map<string, StubProps>();

vi.mock("@/base/partials/DataTable", () => ({
  DataTable: (props: StubProps & { rememberKey?: string }) => {
    tables.set(props.rememberKey ?? "", props);
    return <input data-testid={`search-${props.rememberKey}`} value={props.searchValue} readOnly />;
  },
}));

vi.mock("@/base/shell/partials/InspectorContext", () => ({
  useInspector: () => ({ select: vi.fn(), selectedId: null, enabled: false }),
}));

vi.mock("@/base/hooks/usePolling", () => ({
  usePolling: vi.fn(),
}));

const HOST_URL = "/admin.php?page=acme&route=%2Ftickets";

type Data = ReturnType<typeof denseTableData>;

function tableData(overrides: Partial<Data> = {}): Data {
  return {
    ...denseTableData(),
    pagination: { page: 2, perPage: 10, total: 50, lastPage: 5 },
    sort: { column: "name", direction: "asc" },
    filters: {
      available: [
        { key: "status", label: "Status", type: "select" as const, options: [] },
        { key: "tags", label: "Tags", type: "multiselect" as const, options: [] },
      ],
      applied: {},
    },
    ...overrides,
  } as Data;
}

async function renderTables(
  ...descriptors: Array<{ key: string; data?: Data; meta?: Record<string, unknown> }>
) {
  const { DenseTableBlock } = await import("@/base/blocks/DenseTableBlock");
  const { I18nProvider } = await import("@/i18n/I18nProvider");
  return render(
    <I18nProvider>
      {descriptors.map((d) => (
        <DenseTableBlock
          key={d.key}
          block={block("dense_table", d.key, d.data ?? tableData(), { meta: d.meta })}
        />
      ))}
    </I18nProvider>,
  );
}

/** The table's full emit: DataTable always sends the whole state plus the change. */
function emit(key: string, change: DataTableParamChange) {
  const props = tables.get(key);
  if (!props?.onParamChange) throw new Error(`table ${key} has no onParamChange`);
  act(() => {
    props.onParamChange!({
      page: 1,
      perPage: 10,
      sort: { key: "name", direction: "asc" },
      search: props.searchValue ?? "",
      filters: {},
      ...change,
    });
  });
}

function lastVisit(): { href: string; query: URLSearchParams; options: Record<string, unknown> } {
  const call = mockRouter.visit.mock.calls.at(-1);
  if (!call) throw new Error("no visit");
  const href = call[0] as string;
  return {
    href,
    query: new URLSearchParams(href.split("?")[1] ?? ""),
    options: (call[1] ?? {}) as Record<string, unknown>,
  };
}

/** Names the table may write: only `<key>[...]`; never `page`, `sort`, `search`... at top level. */
function expectHostUntouched(query: URLSearchParams) {
  expect(query.getAll("page")).toEqual(["acme"]);
  expect(query.getAll("route")).toEqual(["/tickets"]);
  for (const name of ["per_page", "sort", "direction", "search"]) {
    expect(query.has(name)).toBe(false);
  }
  for (const name of query.keys()) {
    expect(name.startsWith("filter[")).toBe(false);
  }
}

describe("DenseTableBlock — state under the block key", () => {
  beforeEach(() => {
    history.replaceState(null, "", HOST_URL);
    tables.clear();
    mockRouter.visit.mockClear();
    mockRouter.get.mockClear();
    mockRouter.on.mockClear();
  });

  afterEach(() => {
    cleanup();
    vi.useRealTimers();
    history.replaceState(null, "", "/");
  });

  it("writes a sort change under the key, back on page 1, as one history entry", async () => {
    await renderTables({ key: "tickets" });

    emit("tickets", { page: 1, sort: { key: "name", direction: "desc" } });

    const { href, query, options } = lastVisit();
    expect(href.startsWith("/admin.php?page=acme&route=%2Ftickets&")).toBe(true);
    expect(query.get("tickets[sort]")).toBe("name");
    expect(query.get("tickets[direction]")).toBe("desc");
    expect(query.get("tickets[page]")).toBe("1");
    expect(query.get("tickets[per_page]")).toBe("10");
    expectHostUntouched(query);
    expect(options).toMatchObject({
      method: "get",
      preserveState: true,
      preserveScroll: true,
      only: ["contract"],
    });
    expect(options.replace).not.toBe(true);
    // The whole state is in the href; Inertia gets no data to merge.
    expect(options).not.toHaveProperty("data");
    expect(mockRouter.get).not.toHaveBeenCalled();
  });

  it("omits sort and direction once the sort is cleared", async () => {
    history.replaceState(null, "", `${HOST_URL}&tickets%5Bsort%5D=name&tickets%5Bdirection%5D=asc`);
    await renderTables({ key: "tickets" });

    emit("tickets", { sort: null });

    const { query } = lastVisit();
    expect(query.has("tickets[sort]")).toBe(false);
    expect(query.has("tickets[direction]")).toBe(false);
    expect(query.get("tickets[page]")).toBe("1");
    expectHostUntouched(query);
  });

  it("paginates with the 1-based page and keeps the rest of the state", async () => {
    await renderTables({
      key: "tickets",
      data: tableData({
        filters: { ...tableData().filters, applied: { status: "open" } },
      }),
    });

    emit("tickets", { page: 2, filters: { status: "open" } });

    const { query, options } = lastVisit();
    expect(query.get("tickets[page]")).toBe("3");
    expect(query.get("tickets[per_page]")).toBe("10");
    expect(query.get("tickets[sort]")).toBe("name");
    expect(query.get("tickets[direction]")).toBe("asc");
    expect(query.get("tickets[filter][status]")).toBe("open");
    expectHostUntouched(query);
    expect(options.replace).not.toBe(true);
  });

  it("writes a single-value filter, back on page 1", async () => {
    await renderTables({ key: "tickets" });

    emit("tickets", { page: 1, filters: { status: "open" } });

    const { query } = lastVisit();
    expect(query.getAll("tickets[filter][status]")).toEqual(["open"]);
    expect(query.get("tickets[page]")).toBe("1");
    expectHostUntouched(query);
  });

  it("writes a multiselect filter as a repeated native array, never comma-joined", async () => {
    await renderTables({ key: "tickets" });

    emit("tickets", { filters: { tags: ["bug", "urgent"] } });

    const { query, href } = lastVisit();
    expect(query.getAll("tickets[filter][tags][]")).toEqual(["bug", "urgent"]);
    expect(query.has("tickets[filter][tags]")).toBe(false);
    expect(href).not.toContain("bug%2Curgent");
    expect(href).not.toContain("bug,urgent");
    expect(query.get("tickets[page]")).toBe("1");
  });

  it("removes a cleared filter's key instead of sending it empty", async () => {
    history.replaceState(
      null,
      "",
      `${HOST_URL}&tickets%5Bfilter%5D%5Bstatus%5D=open&tickets[filter][tags][]=bug`,
    );
    await renderTables({
      key: "tickets",
      data: tableData({
        filters: { ...tableData().filters, applied: { status: "open", tags: ["bug"] } },
      }),
    });

    emit("tickets", { page: 1, filters: { tags: ["bug"] } });

    const { query } = lastVisit();
    expect([...query.keys()].some((k) => k.includes("[status]"))).toBe(false);
    expect(query.getAll("tickets[filter][tags][]")).toEqual(["bug"]);
    expect(query.get("tickets[page]")).toBe("1");

    // Clearing the last one leaves no filter parameter at all.
    emit("tickets", { page: 1, filters: {} });
    expect([...lastVisit().query.keys()].some((k) => k.includes("[filter]"))).toBe(false);
  });

  it("changes the page size and goes back to page 1", async () => {
    await renderTables({ key: "tickets" });

    emit("tickets", { page: 1, perPage: 50 });

    const { query, options } = lastVisit();
    expect(query.get("tickets[per_page]")).toBe("50");
    expect(query.get("tickets[page]")).toBe("1");
    expect(query.get("tickets[sort]")).toBe("name");
    expect(options.replace).not.toBe(true);
  });

  it("goes back to page 1 on a sort, search or filter change even if the emit kept the page", async () => {
    await renderTables({ key: "tickets" });

    // The current page is 2 (0-based index 1); the change keeps that index.
    emit("tickets", { page: 1, sort: { key: "email", direction: "asc" } });
    expect(lastVisit().query.get("tickets[page]")).toBe("1");

    emit("tickets", { page: 1, search: "late" });
    expect(lastVisit().query.get("tickets[page]")).toBe("1");

    emit("tickets", { page: 1, filters: { status: "open" } });
    expect(lastVisit().query.get("tickets[page]")).toBe("1");

    // A page change alone keeps the page it asked for.
    emit("tickets", { page: 3 });
    expect(lastVisit().query.get("tickets[page]")).toBe("4");
  });

  it("writes debounced search updates within one window as replacements of one history entry", async () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date("2026-12-07T10:00:00Z"));
    await renderTables({ key: "tickets" });

    // A visit only opens the replace window once it COMMITS: an entry that was
    // never created cannot be replaced. settle() is what the runtime does when
    // the request lands.
    const settle = () =>
      act(() => {
        (lastVisit().options as { onSuccess?: () => void }).onSuccess?.();
      });

    emit("tickets", { page: 0, search: "lat" });
    expect(lastVisit().query.get("tickets[search]")).toBe("lat");
    expect(lastVisit().options.replace).not.toBe(true);
    settle();

    vi.advanceTimersByTime(400);
    emit("tickets", { page: 0, search: "late" });
    expect(lastVisit().query.get("tickets[search]")).toBe("late");
    expect(lastVisit().options.replace).toBe(true);
    settle();

    // A later word, after the window, is a new entry.
    vi.advanceTimersByTime(5000);
    emit("tickets", { page: 0, search: "late order" });
    expect(lastVisit().query.get("tickets[search]")).toBe("late order");
    expect(lastVisit().options.replace).not.toBe(true);
    settle();

    // A non-search change closes the window: the next search is a new entry.
    emit("tickets", { page: 0, sort: { key: "email", direction: "asc" }, search: "late order" });
    expect(lastVisit().options.replace).not.toBe(true);
    emit("tickets", { page: 0, search: "late orders" });
    expect(lastVisit().query.get("tickets[search]")).toBe("late orders");
    expect(lastVisit().options.replace).not.toBe(true);
  });

  it("does not replace an entry the cancelled push never created", async () => {
    // Inertia cancels the visit in flight when a new one starts. If the first
    // search push is cancelled before it commits, there is no entry of its own
    // to replace — and a replace then overwrites the state from BEFORE the
    // search. Back no longer returns to the unsearched table: one entry lost.
    vi.useFakeTimers();
    vi.setSystemTime(new Date("2026-12-07T10:00:00Z"));
    await renderTables({ key: "tickets" });

    emit("tickets", { page: 0, search: "lat" });
    expect(lastVisit().options.replace).not.toBe(true);

    act(() => {
      const options = lastVisit().options as { onCancel?: () => void };
      options.onCancel?.();
    });

    vi.advanceTimersByTime(400);
    emit("tickets", { page: 0, search: "late" });
    expect(lastVisit().query.get("tickets[search]")).toBe("late");
    expect(lastVisit().options.replace).not.toBe(true);
  });

  it("does not keep showing a search the table never applied", async () => {
    // UI-004: the box "never shows a value the table no longer applies".
    // setUrlSearch ran before the visit, so a cancelled or failed request left
    // the box reading "late" over rows that were never filtered — the user
    // sees a search that is not in effect and has no way to tell.
    await renderTables({ key: "tickets" });

    emit("tickets", { page: 0, search: "late" });
    expect(tables.get("tickets")?.searchValue).toBe("late");

    act(() => {
      (lastVisit().options as { onCancel?: () => void }).onCancel?.();
    });

    expect(tables.get("tickets")?.searchValue).toBe("");
  });

  it("omits the search once it is cleared", async () => {
    history.replaceState(null, "", `${HOST_URL}&tickets%5Bsearch%5D=late`);
    await renderTables({ key: "tickets" });

    emit("tickets", { page: 0, search: "" });

    const { query } = lastVisit();
    expect(query.has("tickets[search]")).toBe(false);
    expectHostUntouched(query);
  });

  it("does not write when the emit carries no change", async () => {
    history.replaceState(null, "", `${HOST_URL}&tickets%5Bsearch%5D=late`);
    await renderTables({ key: "tickets" });

    // What the toolbar emits after re-reading the URL: the state it already has.
    emit("tickets", { page: 1, search: "late" });

    expect(mockRouter.visit).not.toHaveBeenCalled();
  });

  it("keeps two tables on one page independent", async () => {
    history.replaceState(null, "", `${HOST_URL}&agents%5Bpage%5D=3&agents%5Bsearch%5D=ana`);
    await renderTables({ key: "tickets" }, { key: "agents" });

    expect((tables.get("agents")?.searchValue ?? "") as string).toBe("ana");
    expect((tables.get("tickets")?.searchValue ?? "") as string).toBe("");

    emit("tickets", { page: 1, sort: { key: "name", direction: "desc" } });

    const { query } = lastVisit();
    expect(query.get("tickets[direction]")).toBe("desc");
    expect(query.get("agents[page]")).toBe("3");
    expect(query.get("agents[search]")).toBe("ana");
    expect(query.has("agents[sort]")).toBe(false);
    expectHostUntouched(query);
  });

  it("encodes &, =, space and brackets so they round-trip", async () => {
    await renderTables({ key: "tickets" });
    const tricky = "a&b=c d[e]";

    emit("tickets", { page: 0, search: tricky, filters: { status: tricky, tags: [tricky] } });

    const { href, query } = lastVisit();
    expect(href).toContain("tickets%5Bsearch%5D=a%26b%3Dc+d%5Be%5D");
    expect(query.get("tickets[search]")).toBe(tricky);
    expect(query.get("tickets[filter][status]")).toBe(tricky);
    expect(query.getAll("tickets[filter][tags][]")).toEqual([tricky]);
    expectHostUntouched(query);
  });

  it("sends per_page even when the contract carries no pagination", async () => {
    // UI-004 wants per_page on every request. A contract without a pagination
    // block left the client with nothing to send, so the server had to guess
    // the page size the user was looking at.
    await renderTables({ key: "tickets", data: tableData({ pagination: undefined }) });
    // perPage: undefined on purpose — the toolbar of a table with no pagination
    // block has no page size to report, which is the case UI-004 covers.
    emit("tickets", { perPage: undefined, sort: { key: "name", direction: "desc" } });

    const { query } = lastVisit();
    expect(query.get("tickets[page]")).toBe("1");
    expect(query.get("tickets[per_page]")).not.toBeNull();
  });

  /**
   * The URL can change under the block in two ways and the block listens to
   * both: the browser's popstate (back, forward) and Inertia's navigate (a
   * visit landing on the same page). The invariant is the same for either and
   * is what UI-004 states — the box shows what the URL says, never a search
   * the table no longer applies.
   *
   * Asserting it per signal is what made the old test fragile: it paired
   * pushState with a hand-dispatched popstate, which no browser produces, so
   * it pinned the listener rather than the behaviour and would fail on a
   * change of mechanism that kept the behaviour intact.
   */
  const urlChangeSignals: Array<[string, () => void]> = [
    ["popstate", () => window.dispatchEvent(new PopStateEvent("popstate"))],
    [
      "an Inertia visit landing on the same page",
      () => {
        const navigate = mockRouter.on.mock.calls.find(([event]) => event === "navigate")?.[1] as
          | (() => void)
          | undefined;
        expect(navigate).toBeTypeOf("function");
        navigate!();
      },
    ],
  ];

  it.each(urlChangeSignals)("the search box follows the URL after %s", async (_name, signal) => {
    history.replaceState(null, "", `${HOST_URL}&tickets%5Bsearch%5D=late`);
    await renderTables({ key: "tickets" });
    expect(tables.get("tickets")?.searchValue).toBe("late");

    act(() => {
      history.pushState(null, "", `${HOST_URL}&tickets%5Bsearch%5D=early`);
      signal();
    });
    expect(tables.get("tickets")?.searchValue).toBe("early");

    act(() => {
      history.pushState(null, "", HOST_URL);
      signal();
    });
    expect(tables.get("tickets")?.searchValue).toBe("");

    // On a URL without a search, the toolbar's echo of "" writes nothing.
    emit("tickets", { page: 1, search: "" });
    expect(mockRouter.visit).not.toHaveBeenCalled();
  });

  it("never reads the top-level ?search=", async () => {
    history.replaceState(null, "", `${HOST_URL}&search=top`);
    await renderTables({ key: "tickets" });

    expect(tables.get("tickets")?.searchValue).toBe("");
  });

  it("a client-side table reads <key>[search] on load and writes nothing", async () => {
    history.replaceState(null, "", `${HOST_URL}&search=top&tickets%5Bsearch%5D=tag%20one`);
    await renderTables({ key: "tickets", meta: { clientSide: true } });

    const props = tables.get("tickets");
    expect(props?.searchValue).toBe("tag one");
    expect(props?.clientSide).toBe(true);
    expect(props?.onParamChange).toBeUndefined();
    expect(mockRouter.visit).not.toHaveBeenCalled();
    expect(mockRouter.get).not.toHaveBeenCalled();
  });
});
