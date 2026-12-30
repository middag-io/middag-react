/**
 * An action that the server turned off, or that is still running, is not
 * pressed again: in the panel of a record and in the bar of the selected rows.
 */
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";

import "../setup";

import { DetailPanelBlock } from "@/base/blocks/DetailPanelBlock";
import { ActionBar } from "@/base/partials/ActionBar";
import { I18nProvider } from "@/i18n/I18nProvider";

import { block } from "../helpers";
import { mockRouter } from "../setup";

const ran = vi.fn();
const action = {
  id: "sync",
  label: "Sync",
  intent: "secondary",
  target: { kind: "request", method: "post", endpoint: "/sync" },
};

const PLACES = {
  "the detail panel": (state: object) => {
    mockRouter.post.mockImplementation(ran);
    const data = { sections: [{ title: "S", fields: [], actions: [{ ...action, ...state }] }] };
    return <DetailPanelBlock block={block("detail_panel", "x", data) as never} />;
  },
  "the bar": (state: object, isLoading = false) => (
    <ActionBar
      selectedCount={1}
      totalCount={1}
      actions={[{ ...action, ...state }] as never}
      onAction={ran}
      isLoading={isLoading}
    />
  ),
};

afterEach(() => {
  cleanup();
  ran.mockReset();
  mockRouter.post.mockReset();
});

const press = (element: React.ReactNode) => {
  render(<I18nProvider>{element}</I18nProvider>);
  const button = screen.getByRole("button", { name: /Sync/ });
  fireEvent.click(button);
  return button;
};

describe.each(Object.entries(PLACES))("an action in %s", (_name, place) => {
  it.each([[{ disabled: true }], [{ loading: true }]])("does not run with %j", (state) => {
    expect(press(place(state))).toBeDisabled();
    expect(ran).not.toHaveBeenCalled();
  });

  it("runs with neither", () => {
    expect(press(place({}))).toBeEnabled();
    expect(ran).toHaveBeenCalledTimes(1);
  });
});

it("does not run in the bar while another one runs", () => {
  expect(press(PLACES["the bar"]({}, true))).toBeDisabled();
  expect(ran).not.toHaveBeenCalled();
});
