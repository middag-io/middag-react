/**
 * The page is updated while the question before an action is open. What counts is
 * the action of the page now, and not the one that was there when it was asked.
 */
import type { ReactNode } from "react";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { toast } from "sonner";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import "../setup";

import { ActionGridBlock } from "@/base/blocks/ActionGridBlock";
import { CardGridBlock } from "@/base/blocks/CardGridBlock";
import { DenseTableBlock } from "@/base/blocks/DenseTableBlock";
import { DetailPanelBlock } from "@/base/blocks/DetailPanelBlock";
import { ActionBar } from "@/base/partials/ActionBar";
import { PageActionButton } from "@/base/partials/PageActionButton";
import { I18nProvider } from "@/i18n/I18nProvider";
import { TEST_IDS } from "@/lib/test-ids";
import { router } from "@/lib/transport";

const sent = vi.fn();
let said: ReturnType<typeof vi.spyOn>;
beforeEach(() => {
  sent.mockReset();
  vi.spyOn(router, "post").mockImplementation(sent);
  vi.spyOn(router, "visit").mockImplementation(sent);
  said = vi.spyOn(toast, "warning").mockReturnValue("");
});
afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
});

type Data = Record<string, unknown>;
const action = (more: Data = {}) => ({
  id: "send",
  label: "Send",
  title: "Card",
  description: "Text",
  icon: "x",
  variant: "button",
  intent: "secondary",
  target: { kind: "request", method: "post", endpoint: "/send" },
  confirmation: { title: "Sure?", message: "It is sent." },
  ...more,
});
const draw = (Block: unknown, data: unknown) => {
  const Any = Block as (props: { block: unknown }) => ReactNode;
  return <Any block={{ type: "x", key: "x", data }} />;
};
const columns = [{ key: "name", label: "Name" }];
const ROW = { id: 1, name: "Ana", state: "open", why: "" };
const ofTheRow =
  (Block: unknown) =>
  (more: Data = {}, row: Data | null = ROW) =>
    draw(Block, { columns, rows: row ? [row] : [], rowActions: [action(more)] });

const WITH_RECORD = { table: ofTheRow(DenseTableBlock), cards: ofTheRow(CardGridBlock) };
const WITH_NONE = {
  "selected rows": (more?: Data) =>
    draw(DenseTableBlock, { columns, rows: [ROW], bulkActions: [action(more)] }),
  "grid of actions": (more?: Data) => draw(ActionGridBlock, { items: [action(more)] }),
  "detail panel": (more?: Data) =>
    draw(DetailPanelBlock, { sections: [{ title: "S", fields: [], actions: [action(more)] }] }),
  "page action": (more?: Data) => <PageActionButton action={action(more) as never} />,
  "action bar": (more?: Data) => (
    <ActionBar selectedCount={1} totalCount={1} actions={[action(more)] as never} onAction={sent} />
  ),
};
const ALL = Object.entries({ ...WITH_RECORD, ...WITH_NONE });

/** Asks on one page, and answers yes on another one. */
async function answers(asked: ReactNode, now: ReactNode) {
  const { rerender } = render(<I18nProvider>{asked}</I18nProvider>);
  const box = screen.queryAllByRole("checkbox").at(-1);
  if (box) fireEvent.click(box);
  const buttons = await screen.findAllByRole("button", { name: "Send" });
  fireEvent.click(buttons.at(-1)!);
  await screen.findByTestId(TEST_IDS.confirmDialog);
  rerender(<I18nProvider>{now}</I18nProvider>);
  fireEvent.click(screen.getByTestId(TEST_IDS.confirmDialogConfirm));
  await waitFor(() => expect(screen.queryByTestId(TEST_IDS.confirmDialog)).toBeNull());
}

const CHANGED = "The page changed, and this action is not available any more. Nothing was sent.";
const RUNNING = "This action is already running. Nothing was sent.";

describe.each(ALL)("the question of the %s", (_, page) => {
  it("sends when nothing changed", async () => {
    await answers(page(), page());
    expect(sent).toHaveBeenCalledTimes(1);
    expect(said).not.toHaveBeenCalled();
  });

  it.each([
    ["disabled", CHANGED],
    ["loading", RUNNING],
  ])("sends nothing when the action is %s by now, and says it", async (key, words) => {
    await answers(page(), page({ [key]: true }));
    expect(sent).not.toHaveBeenCalled();
    expect(said).toHaveBeenCalledExactlyOnceWith(words, { description: undefined });
  });
});

describe.each(Object.entries(WITH_RECORD))("the question of a record of the %s", (_, page) => {
  const open = { field: "state", operator: "equals", value: "open" };
  const done = { field: "state", operator: "equals", value: "done" };
  const DONE = { ...ROW, state: "done", why: "It was sent by Bia" };

  it.each([
    ["disabledWhen", done, CHANGED, DONE.why],
    ["loadingWhen", done, RUNNING, DONE.why],
    ["visibleWhen", open, CHANGED, undefined],
  ])("looks at %s with the record of now", async (key, when, words, description) => {
    const more = { [key]: when, disabledReasonField: "why" };
    await answers(page(more), page(more, DONE));
    expect(sent).not.toHaveBeenCalled();
    expect(said).toHaveBeenCalledExactlyOnceWith(words, { description });
  });

  it("sends nothing when the record is not on the page any more", async () => {
    await answers(page(), page({}, null));
    expect(sent).not.toHaveBeenCalled();
    expect(said).toHaveBeenCalledExactlyOnceWith(CHANGED, { description: undefined });
  });

  it("sends when the record has nothing to find it by", async () => {
    const unnamed = { name: "Ana" };
    await answers(page({}, unnamed), page({}, unnamed));
    expect(sent).toHaveBeenCalledTimes(1);
  });
});
