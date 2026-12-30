/**
 * A form that empties what its conditions hide says it before saving. Any other
 * form says nothing: there the record keeps what it had.
 */
import { act, cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, expect, it } from "vitest";

import "../setup";

import { FormPanelBlock } from "@/base/blocks/FormPanelBlock";
import { I18nProvider } from "@/i18n/I18nProvider";

import { mockRouter, mockUsePage } from "../setup";

const onlyFor = { field: "kind", operator: "equals", value: "company" };
const text = (key: string, props: object = {}) => ({
  kind: "field",
  key,
  component: "text",
  props: { label: key, ...props },
});

const show = (values: object, meta: object = { clearsHiddenFields: true }) =>
  render(
    <I18nProvider>
      <FormPanelBlock
        block={
          {
            type: "form_panel",
            key: "form",
            data: {
              action: "/save",
              method: "post",
              schema: [
                text("kind"),
                text("tax", { visibleWhen: onlyFor }),
                text("fixed", { visibleWhen: onlyFor, readOnly: true }),
                text("shown"),
              ],
              values: { shown: "x", ...values },
              errors: {},
              meta,
            },
          } as never
        }
      />
    </I18nProvider>,
  );
const setKind = (value: string) =>
  fireEvent.change(screen.getByLabelText("kind"), { target: { value } });
const named = () => screen.queryAllByRole("listitem").map((item) => item.textContent);

beforeEach(() => {
  mockUsePage.mockReturnValue({ props: { locale: "en", theme: { strings: {} } }, url: "/" });
  mockRouter.post.mockClear();
});
afterEach(cleanup);

it("names the field that saving empties, and keeps the value when the answer comes back", async () => {
  show({ kind: "company", tax: "123", fixed: "9" });
  expect(named()).toEqual([]);

  setKind("person");
  expect(named()).toEqual(["tax"]);
  expect(screen.getByRole("alert").parentElement).toHaveAttribute("aria-live", "polite");

  setKind("company");
  expect(named()).toEqual([]);
  expect(screen.getByLabelText("tax")).toHaveValue("123");

  setKind("person");
  await act(async () => void fireEvent.click(screen.getByRole("button", { name: /^Save/ })));
  await waitFor(() => expect(mockRouter.post).toHaveBeenCalled());
  expect(mockRouter.post.mock.calls[0]![1]).toEqual({ kind: "person", shown: "x" });
});

it.each([[""], [null], [undefined], [false], [[]]])(
  "says nothing of a field that held %j",
  (tax) => {
    show({ kind: "person", tax });
    expect(named()).toEqual([]);
  },
);

it("says nothing of what was typed and never saved", () => {
  show({ kind: "company" });
  fireEvent.change(screen.getByLabelText("tax"), { target: { value: "1" } });
  setKind("person");
  expect(named()).toEqual([]);
});

it.each([[{}], [{ clearsHiddenFields: false }], [{ clearsHiddenFields: "1" }]])(
  "says nothing in a form with %j, whose record keeps the value",
  (meta) => {
    show({ kind: "person", tax: "123" }, meta);
    expect(screen.queryByRole("alert")).toBeNull();
  },
);

it("counts zero as something that was saved", () => {
  show({ kind: "person", tax: 0 });
  expect(named()).toEqual(["tax"]);
});
