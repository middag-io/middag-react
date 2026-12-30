/**
 * The question before an action names what it is about: the record of a row or
 * of a card, and how many were selected. The same text comes out of each place
 * that asks.
 */
import type { ReactNode } from "react";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import "../setup";

import { ActionGridBlock } from "@/base/blocks/ActionGridBlock";
import { CardGridBlock } from "@/base/blocks/CardGridBlock";
import { DenseTableBlock } from "@/base/blocks/DenseTableBlock";
import { DetailPanelBlock } from "@/base/blocks/DetailPanelBlock";
import { ActionBar } from "@/base/partials/ActionBar";
import { ConfirmationDialog } from "@/base/partials/ConfirmationDialog";
import { PageActionButton } from "@/base/partials/PageActionButton";
import { questionOf } from "@/base/utils/question-of";
import { I18nProvider } from "@/i18n/I18nProvider";
import { TEST_IDS } from "@/lib/test-ids";

import { mockUsePage } from "../setup";

const confirmation = {
  title: "Delete {name}?",
  message: "{name} leaves the {missing}list.",
  confirmLabel: "Delete {name}",
  cancelLabel: "Keep {name}",
  intent: "danger",
};
const action = {
  id: "delete",
  label: "Delete",
  target: { kind: "request", method: "delete", endpoint: "/people/{id}" },
  confirmation,
};
const row = { id: 1, name: "Ana <b>{id}</b>" };
const columns = [{ key: "name", label: "Name" }];

const show = (element: ReactNode) => render(<I18nProvider>{element}</I18nProvider>);
const draw = (Block: unknown, data: unknown) => {
  const Any = Block as (props: { block: unknown }) => ReactNode;
  show(<Any block={{ type: "x", key: "x", data }} />);
};
const asked = () => {
  const dialog = screen.getByTestId(TEST_IDS.confirmDialog);
  const cancel = screen.getByTestId(TEST_IDS.confirmDialogCancel);
  const confirm = screen.getByTestId(TEST_IDS.confirmDialogConfirm);
  const [title, message] = ["title", "description"].map(
    (part) => dialog.querySelector(`[data-slot="dialog-${part}"]`)?.textContent,
  );
  // The other half of the button is drawn only while it waits.
  const label = confirm.querySelector('[data-slot="loading-button-label"]')?.textContent;
  return [title, message, label, cancel.textContent];
};
const press = async (name: string) => {
  fireEvent.click(await screen.findByRole("button", { name }));
};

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

describe("the question before an action", () => {
  const OF_THE_ROW = [
    `Delete ${row.name}?`,
    `${row.name} leaves the list.`,
    `Delete ${row.name}`,
    `Keep ${row.name}`,
  ];

  it("names the row of a table", async () => {
    draw(DenseTableBlock, { columns, rows: [row], rowActions: [action] });
    await press("Delete");
    expect(asked()).toEqual(OF_THE_ROW);
  });

  it("names it also while the person waits", () => {
    const waits = { ...confirmation, waitingMessage: "Taking {name} out" };
    const read = questionOf(waits as never, ((key: string) => key) as never, row);
    expect(read.waitingMessage).toBe(`Taking ${row.name} out`);
  });

  it("names the card of a grid", async () => {
    draw(CardGridBlock, { columns, rows: [row], rowActions: [action] });
    await press("Delete");
    expect(asked()).toEqual(OF_THE_ROW);
  });

  const page = { ...action, target: { ...action.target, endpoint: "/people/1" } };
  it.each([
    ["a page action", () => show(<PageActionButton action={page as never} />)],
    [
      "an action grid",
      () =>
        draw(ActionGridBlock, {
          items: [{ ...page, icon: "x", title: "Card", description: "Text" }],
        }),
    ],
    [
      "a detail panel",
      () => draw(DetailPanelBlock, { sections: [{ title: "S", fields: [], actions: [page] }] }),
    ],
  ])("leaves the text as it was written in %s, that has no record", async (_name, open) => {
    open();
    await press("Delete");
    expect(asked()).toEqual([
      "Delete {name}?",
      "{name} leaves the {missing}list.",
      "Delete {name}",
      "Keep {name}",
    ]);
  });

  it("says how many were selected, in the bar and in the table", async () => {
    const many = {
      ...page,
      confirmation: {
        title: "Delete {count}?",
        message: "All {count}.",
        confirmLabel: "Yes, {count}",
      },
    };
    const answer = ["Delete 1?", "All 1.", "Yes, 1", "Cancel"];
    show(
      <ActionBar selectedCount={1} totalCount={1} actions={[many] as never} onAction={vi.fn()} />,
    );
    await press("Delete");
    expect(asked()).toEqual(answer);
    cleanup();

    draw(DenseTableBlock, { columns, rows: [row], bulkActions: [many] });
    fireEvent.click(screen.getAllByRole("checkbox").at(-1)!);
    await press("Delete");
    expect(asked()).toEqual(answer);
  });

  it("starts at the button that does nothing", async () => {
    show(
      <ConfirmationDialog
        open
        onClose={vi.fn()}
        onConfirm={vi.fn()}
        title="Delete?"
        message="It does not come back."
        intent="danger"
      />,
    );
    await waitFor(() => expect(screen.getByTestId(TEST_IDS.confirmDialogCancel)).toHaveFocus());
  });
});
