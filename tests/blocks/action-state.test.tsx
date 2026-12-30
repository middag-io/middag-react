/** An action that the server disabled, or that is running, does nothing: in the table, the cards and the bar. */
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import "../setup";

import { CardGridBlock } from "@/base/blocks/CardGridBlock";
import { DenseTableBlock } from "@/base/blocks/DenseTableBlock";
import { I18nProvider } from "@/i18n/I18nProvider";
import { router } from "@/lib/transport";

import { block } from "../helpers";

const post = vi.fn();
beforeEach(() => {
  vi.spyOn(router, "post").mockImplementation(post);
  // The bar of the selected rows sends its body by visit.
  vi.spyOn(router, "visit").mockImplementation(post);
});
afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
  post.mockReset();
});

const action = (id: string, more: object = {}) => ({
  id,
  label: id,
  variant: "button",
  target: { kind: "request", endpoint: `/${id}`, method: "post" },
  intent: "secondary",
  ...more,
});
const data = (rowActions: object[], more: object = {}) => ({
  columns: [{ key: "name", label: "Name" }],
  rows: [{ id: 1, name: "Ana", busy: "yes", why: "It was sent" }],
  rowActions,
  ...more,
});
const SURFACES = {
  table: (actions: object[]) => (
    <DenseTableBlock block={block("dense_table", "t", data(actions)) as never} />
  ),
  cards: (actions: object[]) => (
    <CardGridBlock block={block("card_grid", "c", data(actions)) as never} />
  ),
};
const busy = { field: "busy", operator: "equals", value: "yes" };
const free = { field: "busy", operator: "equals", value: "no" };
// The mark of what is loading comes in the name, before the label.
const named = (name: string) =>
  screen.queryByRole("button", { name: (said) => said.endsWith(name) });

/** By the mouse, and by the keyboard, that needs the focus and does not get it. */
function tries(button: HTMLElement) {
  fireEvent.click(button);
  button.focus();
  expect(document.activeElement).not.toBe(button);
}

describe.each(Object.entries(SURFACES))("the action of a record, in the %s", (_, surface) => {
  const show = (...actions: object[]) => render(<I18nProvider>{surface(actions)}</I18nProvider>);

  it.each([
    ["disabled", { disabled: true }],
    ["loading", { loading: true }],
    ["disabledWhen", { disabledWhen: busy }],
    ["loadingWhen", { loadingWhen: busy }],
    // What is fixed is not undone by a condition that does not hold.
    ["disabled, with a condition", { disabled: true, disabledWhen: free }],
    ["loading, with a condition", { loading: true, loadingWhen: free }],
  ])("does nothing with %s", (_name, more) => {
    show(action("Send", more), action("Open"));
    const button = named("Send")!;
    expect(button).toBeDisabled();
    expect(button.querySelector(".animate-spin") !== null).toBe(
      "loading" in more || "loadingWhen" in more,
    );
    tries(button);
    expect(post).not.toHaveBeenCalled();

    fireEvent.click(named("Open")!);
    expect(post).toHaveBeenCalledTimes(1);
  });

  it("says why, and takes away what is not for this record", () => {
    show(
      action("Send", { disabled: true, disabledReasonField: "why" }),
      action("Gone", { visibleWhen: free }),
      action("Here", { visibleWhen: busy }),
    );
    expect(named("Send")).toHaveAttribute("title", "It was sent");
    expect(named("Gone")).toBeNull();
    expect(named("Here")).toBeEnabled();
  });
});

it("does nothing from the menu of the other actions of a row", async () => {
  const actions = [action("a"), action("b"), action("Send", { disabled: true }), action("Open")];
  render(<I18nProvider>{SURFACES.table(actions)}</I18nProvider>);
  const enter = { key: "Enter", code: "Enter" };
  fireEvent.keyDown(screen.getByRole("button", { name: /actions/i }), enter);
  const item = await screen.findByRole("menuitem", { name: "Send" });
  expect(item).toHaveAttribute("aria-disabled", "true");
  fireEvent.click(item);
  fireEvent.keyDown(item, enter);
  expect(post).not.toHaveBeenCalled();
  fireEvent.keyDown(screen.getByRole("menuitem", { name: "Open" }), enter);
  expect(post).toHaveBeenCalledTimes(1);
});

it.each([["disabled"], ["loading"]])("does nothing for the selected rows with %s", (key) => {
  const bulkActions = [action("Send", { [key]: true }), action("Open")];
  render(
    <I18nProvider>
      <DenseTableBlock block={block("dense_table", "t", data([], { bulkActions })) as never} />
    </I18nProvider>,
  );
  fireEvent.click(screen.getAllByRole("checkbox").at(-1)!);
  expect(named("Send")).toBeDisabled();
  tries(named("Send")!);
  expect(post).not.toHaveBeenCalled();
  fireEvent.click(named("Open")!);
  expect(post).toHaveBeenCalledTimes(1);
});
