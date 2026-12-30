/**
 * What takes something out of the screen does not take the keyboard with it:
 * the focus goes to what is beside, and never back to the top of the page.
 */
import { useLayoutEffect, useState, type ReactNode } from "react";
import { act, cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import "../setup";

import { ActionGridBlock } from "@/base/blocks/ActionGridBlock";
import { ActivityTimelineBlock } from "@/base/blocks/ActivityTimelineBlock";
import { CardGridBlock } from "@/base/blocks/CardGridBlock";
import { FileUploadField } from "@/base/form/fields/FileUploadField";
import { MultiSelectField } from "@/base/form/fields/MultiSelectField";
import { TagsField } from "@/base/form/fields/TagsField";
import { useFocusAfterRemoval } from "@/base/hooks/useFocusAfterRemoval";
import { DataTable } from "@/base/partials/DataTable";
import { FilterBar } from "@/base/partials/FilterBar";
import { I18nProvider } from "@/i18n/I18nProvider";

import { activityTimelineData, block } from "../helpers";
import { mockRouter, mockUsePage } from "../setup";

const show = (element: ReactNode) => render(<I18nProvider>{element}</I18nProvider>);
const focused = () =>
  document.activeElement?.getAttribute("aria-label") ?? document.activeElement?.textContent;
/** As Enter does: the button has the focus when it is pressed. */
async function press(name: string | RegExp) {
  const button = screen.getAllByRole("button", { name })[0]!;
  act(() => button.focus());
  await act(async () => fireEvent.click(button));
}

beforeEach(() => {
  mockUsePage.mockReturnValue({
    props: { locale: "en", theme: { strings: {} }, auth: null },
    url: "/",
  });
  vi.stubGlobal("matchMedia", () => ({
    matches: false,
    addEventListener() {},
    removeEventListener() {},
  }));
});
afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

/** Draws `list` with a way to change it, as a page that comes again does. */
function changing<T>(first: T, draw: (value: T, change: (next: T) => void) => ReactNode) {
  let change!: (next: T) => void;
  function Host() {
    const [value, setValue] = useState(first);
    useLayoutEffect(() => {
      change = setValue;
    });
    return draw(value, setValue);
  }
  show(<Host />);
  return async (next: T) => act(async () => change(next));
}

describe("the focus goes beside what was taken out", () => {
  it("of a list of tags, and to the field after the last one", async () => {
    changing(["a", "b", "c"], (value, change) => (
      <TagsField id="t" value={value} onChange={change as never} />
    ));
    await press(/ b$/);
    expect(focused()).toMatch(/ [ac]$/);
    await press(/ a$/);
    expect(focused()).toMatch(/ c$/);
    await press(/ c$/);
    expect(screen.getByRole("textbox")).toHaveFocus();
  });

  it("of a list of files, and to the button that chooses one after the last", async () => {
    const files = ["one", "two"].map((name) => ({ name, size: 1, type: "x/y", id: name, url: "" }));
    show(<FileUploadField id="f" value={files} onChange={vi.fn()} multiple maxFiles={5} />);
    await press("Remove one");
    expect(focused()).toBe("Remove two");
    await press("Remove two");
    expect(focused()).toBe("Browse files");
  });

  it("of the ones that were chosen in a list", async () => {
    const options = Array.from({ length: 30 }, (_, i) => ({ value: `${i}`, label: `Item ${i}` }));
    changing(["1", "2"], (value, change) => (
      <MultiSelectField id="m" value={value} options={options} onChange={change as never} />
    ));
    await press(/Item 1$/);
    expect(focused()).toMatch(/Item 2$/);
    await press(/Item 2$/);
    expect(document.activeElement?.closest("#m")).not.toBeNull();
  });

  it("of the filters, and to the button that adds one after the last", async () => {
    const filters = ["a", "b"].map((key) => ({ key, label: key, type: "select" as const }));
    changing<Record<string, string>>({ a: "1", b: "2" }, (applied, change) => (
      <FilterBar
        filters={filters}
        applied={applied}
        onApply={vi.fn()}
        onRemove={(key) =>
          change(Object.fromEntries(Object.entries(applied).filter(([one]) => one !== key)))
        }
        onClearAll={() => change({})}
      />
    ));
    await press("Remove filter a");
    expect(focused()).toBe("Remove filter b");
    await press("Remove filter b");
    expect(focused()).toMatch(/^Filter/);
  });

  const columns = [{ key: "name", label: "Name" }];
  const rows = [1, 2, 3].map((id) => ({ id, name: `Row ${id}` }));

  it("of the rows of a table, after the one that was deleted", async () => {
    const actions = [{ id: "delete", label: "Delete", onClick: vi.fn() }];
    const change = changing(rows, (value) => (
      <DataTable
        rowKey={((row: { id: number }) => String(row.id)) as never}
        columns={columns as never}
        rows={value as never}
        rowActions={actions as never}
      />
    ));
    const buttons = screen.getAllByRole("button", { name: /Delete/ });
    act(() => buttons[1]!.focus());
    await change(rows.filter(({ id }) => id !== 2));
    expect(document.activeElement?.closest("tr")).toHaveTextContent("Row 3");
  });

  const cards = {
    columns,
    rows,
    rowActions: [{ id: "x", label: "Delete", target: { kind: "request", endpoint: "/{id}" } }],
    emptyState: { title: "Nothing", cta: { label: "New one", href: "/new" } },
  };
  it("of the cards, also when the list becomes empty", async () => {
    const change = changing(rows, (value) => (
      <CardGridBlock block={block("card_grid", "c", { ...cards, rows: value }) as never} />
    ));
    act(() => screen.getAllByRole("button", { name: "Delete" })[0]!.focus());
    await change(rows.slice(1));
    expect(screen.getAllByRole("button", { name: "Delete" })[0]).toHaveFocus();
    await change([]);
    expect(screen.getByRole("link", { name: "New one" })).toHaveFocus();
  });

  it("of an entry marked as read, and of the button that brings more", async () => {
    const data = activityTimelineData();
    data.groups[0]!.entries = data.groups[0]!.entries.map((entry, i) => ({
      ...entry,
      read: false,
      markReadHref: `/read/${i}`,
    }));
    const more = { ...data, hasMore: true, loadMoreHref: "/more" };
    const change = changing(more, (value) => (
      <ActivityTimelineBlock block={block("activity_timeline", "a", value) as never} />
    ));
    const [first, second] = screen.getAllByRole("button", { name: /read/i });
    act(() => first!.focus());
    await act(async () => fireEvent.click(first!));
    expect(second).toHaveFocus();

    mockRouter.get.mockClear();
    await press(/more/i);
    // It is still there, and has the focus, while it waits.
    expect(focused()).toMatch(/more/i);
    await press(/more/i);
    expect(mockRouter.get).toHaveBeenCalledTimes(1);
    await change({ ...data, hasMore: false } as never);
    expect(second).toHaveFocus();

    // With nothing left to use there, the place itself takes it.
    await change({ ...data, groups: [] } as never);
    expect(document.activeElement).not.toBe(document.body);
    expect(document.activeElement).toHaveTextContent(/no .*activity/i);
  });

  it("of a message that was dismissed", async () => {
    const item = {
      id: "i",
      label: "Run",
      title: "Run",
      description: "",
      target: { kind: "request" },
    };
    const data = { items: [item], flash: { success: true, message: "Done" } };
    show(<ActionGridBlock block={block("action_grid", "g", data) as never} />);
    await press("Dismiss");
    expect(focused()).toBe("Run");
  });
});

describe("it moves nothing", () => {
  const list = (value: string[]) => (
    <>
      <TagsField id="t" value={value} onChange={vi.fn()} />
      <button>Outside</button>
    </>
  );

  it("when the focus is elsewhere", async () => {
    const change = changing(["a", "b"], list);
    act(() => screen.getByRole("button", { name: / a$/ }).focus());
    act(() => screen.getByRole("button", { name: "Outside" }).focus());
    await change(["b"]);
    expect(screen.getByRole("button", { name: "Outside" })).toHaveFocus();
  });

  it("when the person left the place before it went away", async () => {
    vi.spyOn(document, "hasFocus").mockReturnValue(true);
    const change = changing(["a", "b"], list);
    const button = screen.getByRole("button", { name: / a$/ });
    act(() => button.focus());
    await act(async () => button.blur());
    await change(["b"]);
    expect(document.body).toHaveFocus();
  });
});

it.each([
  ["b", "c"],
  ["f", "e"],
])("a dialog that closes after the row %s is gone gives the focus to %s", async (gone, next) => {
  const { ConfirmationDialog } = await import("@/base/partials/ConfirmationDialog");
  const all = ["a", "b", "c", "d", "e", "f"];
  const change = changing({ open: false, rows: all }, ({ open, rows: names }) => (
    <main>
      <ul>
        {names.map((name) => (
          <li key={name}>
            <button>{name}</button>
          </li>
        ))}
      </ul>
      <ConfirmationDialog
        open={open}
        onClose={vi.fn()}
        onConfirm={vi.fn()}
        title="Delete?"
        message="a"
      />
    </main>
  ));
  const left = all.filter((name) => name !== gone);
  act(() => screen.getByRole("button", { name: gone }).focus());
  await change({ open: true, rows: all });
  await change({ open: true, rows: left });
  await change({ open: false, rows: left });
  await waitFor(() => expect(screen.getByRole("button", { name: next })).toHaveFocus());
});

describe("a dialog that closes after its opener is gone", () => {
  /** Opens a dialog from the button `opener` of `first`, and closes it over `next`. */
  async function closesOver(first: ReactNode, opener: string, next: ReactNode) {
    const { ConfirmationDialog } = await import("@/base/partials/ConfirmationDialog");
    const change = changing({ open: false, content: first }, ({ open, content }) => (
      <main>
        {content}
        <ConfirmationDialog
          open={open}
          onClose={vi.fn()}
          onConfirm={vi.fn()}
          title="Delete?"
          message="a"
        />
      </main>
    ));
    act(() => screen.getByRole("button", { name: opener }).focus());
    await change({ open: true, content: first });
    await change({ open: true, content: next });
    await change({ open: false, content: next });
  }

  it("gives the focus to what took its place, before what is outside", async () => {
    const list = (inside: ReactNode) => (
      <>
        <section>{inside}</section>
        <button>Outside</button>
      </>
    );
    await closesOver(
      list(<button key="a">Delete</button>),
      "Delete",
      list(<button key="b">New one</button>),
    );
    await waitFor(() => expect(screen.getByRole("button", { name: "New one" })).toHaveFocus());
  });

  it("gives the focus to the last control of the row before", async () => {
    const list = (names: string[]) => (
      <ul>
        {names.map((name) => (
          <li key={name}>
            <button>{`Edit ${name}`}</button>
            <button>{`Delete ${name}`}</button>
          </li>
        ))}
      </ul>
    );
    await closesOver(list(["a", "b"]), "Delete b", list(["a"]));
    await waitFor(() => expect(screen.getByRole("button", { name: "Delete a" })).toHaveFocus());
  });
});

function Names({ names, off }: { names: string[]; off?: string }) {
  const ref = useFocusAfterRemoval<HTMLUListElement>();
  return (
    <section>
      <ul ref={ref}>
        {names.map((name) => (
          <li key={name}>
            <button disabled={name === off}>{name}</button>
          </li>
        ))}
      </ul>
    </section>
  );
}

it("a control that is off does not take the focus of the one that left", async () => {
  const change = changing(["a", "b", "c"], (names) => <Names names={names} off="b" />);
  act(() => screen.getByRole("button", { name: "a" }).focus());
  await change(["b", "c"]);
  expect(screen.getByRole("button", { name: "c" })).toHaveFocus();
});

it("a place with nothing left takes the focus only until the person goes on", async () => {
  const change = changing(["a"], (names) => <Names names={names} />);
  act(() => screen.getByRole("button", { name: "a" }).focus());
  await change([]);
  const place = document.activeElement as HTMLElement;
  expect(place.tagName).toBe("SECTION");
  expect(place).toHaveAttribute("tabindex", "-1");
  act(() => place.blur());
  expect(place).not.toHaveAttribute("tabindex");
});

it("the focus goes to the one before, after the last of a list", async () => {
  const list = (names: string[]) => (
    <DataTable
      rowKey={((row: { id: string }) => row.id) as never}
      columns={[{ key: "id", label: "Name" }] as never}
      rows={names.map((id) => ({ id })) as never}
      rowActions={[{ id: "delete", label: "Delete", onClick: vi.fn() }] as never}
    />
  );
  const change = changing(["a", "b", "c"], list);
  const inRow = () => document.activeElement?.closest("tr")?.textContent;
  act(() => screen.getAllByRole("button", { name: /Delete/ })[2]!.focus());
  await change(["a", "b"]);
  expect(inRow()).toContain("b");
});

it("a dialog that closes after its opener is gone gives the focus to what was around", async () => {
  const { ConfirmationDialog } = await import("@/base/partials/ConfirmationDialog");
  const change = changing({ open: false, rows: ["a", "b"] }, ({ open, rows: names }) => (
    <main>
      <ul>
        {names.map((name) => (
          <li key={name}>
            <button>{name}</button>
          </li>
        ))}
      </ul>
      <ConfirmationDialog
        open={open}
        onClose={vi.fn()}
        onConfirm={vi.fn()}
        title="Delete?"
        message="a"
      />
    </main>
  ));
  act(() => screen.getByRole("button", { name: "a" }).focus());
  await change({ open: true, rows: ["a", "b"] });
  await change({ open: true, rows: ["b"] });
  await change({ open: false, rows: ["b"] });
  await waitFor(() => expect(screen.getByRole("button", { name: "b" })).toHaveFocus());
});
