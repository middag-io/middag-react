/**
 * An option that may not be chosen any more: the field that holds it shows its
 * name, with the reason in words, and does not offer it again.
 */
import { useState } from "react";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";

import "../setup";

import { FormField, type FieldDescriptor } from "@/base/form/FormField";
import { I18nProvider } from "@/i18n/I18nProvider";

afterEach(cleanup);

const options = [
  { value: "1", label: "Open school" },
  { value: "2", label: "Closed school", allowed: false },
  { value: "3", label: "Other closed one", allowed: false },
];
const MARKED = "Closed school (cannot be chosen any more)";

function Field({ component, first }: { component: string; first: unknown }) {
  const [value, setValue] = useState(first);
  const field = { kind: "field", key: "school", component, props: { label: "School", options } };
  return (
    <I18nProvider>
      <FormField field={field as FieldDescriptor} value={value} onChange={setValue} />
      <button onClick={() => setValue(Array.isArray(first) ? ["1"] : "1")}>
        Choose the open one
      </button>
      <output>{JSON.stringify(value)}</output>
    </I18nProvider>
  );
}

const closed = () => screen.queryAllByText(/closed/i).map((element) => element.textContent);

describe.each([
  ["radio", "2"],
  ["multiselect", ["2"]],
  ["native_select", "2"],
  ["select", "2"],
])("a field %s", (component, held) => {
  it("shows the one that it holds, marked, until another one is chosen", () => {
    render(<Field component={component} first={held} />);
    expect(new Set(closed())).toEqual(new Set([MARKED]));
    // Nobody changed it, so it is what the form sends.
    expect(screen.getByRole("status")).toHaveTextContent(JSON.stringify(held));

    fireEvent.click(screen.getByText("Choose the open one"));
    expect(closed()).toEqual([]);
  });

  it("does not offer one that it does not hold", () => {
    render(<Field component={component} first={Array.isArray(held) ? [] : ""} />);
    expect(closed()).toEqual([]);
  });
});

it.each([["autocomplete"], ["entity_picker"]])(
  "a field %s shows it marked in its text",
  (component) => {
    render(<Field component={component} first="2" />);
    expect(screen.getByRole("combobox")).toHaveValue(MARKED);
  },
);

it("shows the name that came with the page in a picker that searches on the server", async () => {
  const field = {
    kind: "field",
    key: "school",
    component: "entity_picker",
    props: { label: "School", options, autocompleteHref: "/schools" },
  };
  render(
    <I18nProvider>
      <FormField field={field as FieldDescriptor} value="2" onChange={() => {}} />
    </I18nProvider>,
  );
  expect(screen.getByRole("combobox")).toHaveValue(MARKED);

  fireEvent.click(screen.getByRole("button", { name: "Show options" }));
  expect(await screen.findByRole("option", { name: MARKED })).toBeVisible();
});

it.each([
  ["radio", "radio"],
  ["select", "option"],
  ["native_select", "option"],
  ["autocomplete", "option"],
  ["entity_picker", "option"],
])("tells a screen reader that the one of a field %s is not a choice", async (component, role) => {
  render(<Field component={component} first="2" />);
  if (component === "select") {
    // The list of the primitive scrolls to the chosen one, and jsdom has no layout.
    Element.prototype.scrollIntoView ??= () => {};
    fireEvent.keyDown(screen.getByRole("combobox"), { key: "Enter" });
  } else if (role === "option" && component !== "native_select") {
    fireEvent.click(screen.getByRole("button", { name: "Show options" }));
  }
  const marked = await screen.findByRole(role, { name: MARKED });
  const open = screen.getByRole(role, { name: "Open school" });
  const refused = (element: HTMLElement) =>
    element.matches(":disabled") || element.getAttribute("aria-disabled") === "true";
  expect([refused(marked), refused(open)]).toEqual([true, false]);
});

it("lets a list take it out", () => {
  render(<Field component="multiselect" first={["2", "1"]} />);
  fireEvent.click(screen.getByRole("checkbox", { name: MARKED }));
  expect(screen.getByRole("status")).toHaveTextContent('["1"]');
  expect(closed()).toEqual([]);
});
