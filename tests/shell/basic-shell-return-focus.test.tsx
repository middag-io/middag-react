/**
 * What closes gives the focus back to what opened it: the editable panel opened
 * from a row of a table, and the menu of a phone. Without it the focus goes to
 * the body, and a keyboard user starts again from the top of the page.
 */

import type { ReactElement } from "react";
import { act, cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";

import "../setup";

import { DenseTableBlock } from "@/base/blocks/DenseTableBlock";
import { BasicShell } from "@/base/shell/BasicShell";
import { I18nProvider } from "@/i18n/I18nProvider";

import { serveForm } from "../helpers";
import { mockUsePage } from "../setup";

const table = {
  type: "dense_table",
  key: "tasks",
  data: {
    columns: [{ key: "title", label: "Title", sortable: true }],
    rows: [
      { id: 1, title: "Write the guide" },
      { id: 2, title: "Review" },
    ],
    rowKey: "id",
    rowActions: [
      { id: "quick_edit", label: "Quick edit", icon: "edit", target: { kind: "panel" } },
    ],
  },
};

function renderShell(children?: ReactElement) {
  mockUsePage.mockReturnValue({
    props: {
      theme: { appearance: "light", strings: {} },
      flash: {},
      locale: "en",
      version: "0.0.0-test",
      scope: {},
      navigation: {
        tree: [{ key: "tasks", label: "Tasks", href: "/tasks" }],
        activeKey: "",
        footer: [],
      },
      editablePanel: { endpoint: "/tasks/{id}/form" },
    },
    url: "/tasks",
  });
  return render(
    <I18nProvider>
      <BasicShell>{children}</BasicShell>
    </I18nProvider>,
  );
}

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

describe("the focus after closing", () => {
  it("goes back to the button of the row that opened the panel", async () => {
    serveForm({ title: "Edit the task", schema: [], values: {} });
    renderShell(<DenseTableBlock block={table as never} />);
    const opener = screen.getAllByRole("button", { name: "Quick edit" })[0];
    act(() => opener.focus());
    fireEvent.click(opener);
    const panel = await screen.findByRole("dialog", { name: "Edit the task" });
    expect(panel).toHaveFocus();
    // The same button, and not a new one in its place.
    expect(opener).toBeInTheDocument();

    fireEvent.keyDown(document, { key: "Escape" });
    await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
    expect(opener).toHaveFocus();
  });

  it("goes back to the button that opened the menu of a phone", async () => {
    vi.stubGlobal("innerWidth", 390);
    renderShell();
    const opener = screen.getByRole("button", { name: "Toggle Sidebar" });
    act(() => opener.focus());
    fireEvent.click(opener);
    const menu = await screen.findByRole("dialog");
    await waitFor(() => expect(menu).toContainElement(document.activeElement as HTMLElement));

    fireEvent.keyDown(document.activeElement as HTMLElement, { key: "Escape" });
    await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
    await waitFor(() => expect(opener).toHaveFocus());
  });
});
