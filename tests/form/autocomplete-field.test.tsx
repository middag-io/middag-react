import { useState } from "react";
import { act, cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";

import "../setup";

import { FormField, type FieldDescriptor } from "@/base/form/FormField";
import { I18nProvider } from "@/i18n/I18nProvider";

afterEach(() => cleanup());

const OPTIONS = [
  { value: "br", label: "Brazil" },
  { value: "pt", label: "Portugal" },
  { value: "ar", label: "Argentina" },
];

function renderAutocomplete(
  initial: unknown,
  props: Record<string, unknown> = {},
): { onChange: ReturnType<typeof vi.fn>; input: HTMLInputElement } {
  const onChange = vi.fn();
  const field = {
    key: "country",
    kind: "field",
    component: "autocomplete",
    props: { label: "Country", options: OPTIONS, ...props },
  } as FieldDescriptor;
  function Host() {
    const [value, setValue] = useState<unknown>(initial);
    return (
      <FormField
        field={field}
        value={value}
        onChange={(next) => {
          onChange(next);
          setValue(next);
        }}
      />
    );
  }
  render(
    <I18nProvider>
      <Host />
    </I18nProvider>,
  );
  return {
    onChange,
    input: screen.getByRole("combobox", { name: /^Country/ }) as HTMLInputElement,
  };
}

/** Opens the list (jsdom does not open it on a synthetic change) and types. */
async function type(input: HTMLInputElement, text: string): Promise<void> {
  if (input.getAttribute("aria-expanded") !== "true") {
    await act(async () => {
      input.focus();
      fireEvent.keyDown(input, { key: "ArrowDown" });
    });
  }
  await act(async () => {
    fireEvent.change(input, { target: { value: text } });
  });
}

function optionNames(): string[] {
  return screen.queryAllByRole("option").map((option) => option.textContent ?? "");
}

describe("autocomplete field", () => {
  it("is a combobox that the label focuses, with the search placeholder", () => {
    const { input } = renderAutocomplete("");
    expect(input.id).toBe(screen.getByText("Country").closest("label")?.getAttribute("for"));
    expect(input.placeholder).toBe("Search...");
  });

  it("starts with the selected option's label", () => {
    const { input, onChange } = renderAutocomplete("pt");
    expect(input.value).toBe("Portugal");
    expect(onChange).not.toHaveBeenCalled();
  });

  it("keeps a value that is not among the options and shows it as is", () => {
    const { input, onChange } = renderAutocomplete("legacy-code");
    expect(input.value).toBe("legacy-code");
    expect(onChange).not.toHaveBeenCalled();
  });

  it("filters by label ignoring case", async () => {
    const { input } = renderAutocomplete("");
    await type(input, "PORT");
    expect(optionNames()).toEqual(["Portugal"]);

    await type(input, "a");
    expect(optionNames()).toEqual(["Brazil", "Portugal", "Argentina"]);
  });

  it("shows the empty message when nothing matches", async () => {
    const { input } = renderAutocomplete("");
    await type(input, "zzz");
    expect(optionNames()).toEqual([]);
    expect(screen.getByText("No results found")).toBeDefined();
  });

  it("reports the option value, not the label, when an option is picked", async () => {
    const { input, onChange } = renderAutocomplete("");
    await type(input, "arg");
    await act(async () => {
      fireEvent.click(screen.getByRole("option", { name: "Argentina" }));
    });
    expect(onChange).toHaveBeenLastCalledWith("ar");
    expect(input.value).toBe("Argentina");
  });

  it("picks with the arrow keys and Enter", async () => {
    const { input, onChange } = renderAutocomplete("");
    await type(input, "bra");
    await act(async () => {
      fireEvent.keyDown(input, { key: "ArrowDown" });
    });
    await act(async () => {
      fireEvent.keyDown(input, { key: "Enter" });
    });
    expect(onChange).toHaveBeenLastCalledWith("br");
  });

  it("clears to ''", async () => {
    const { onChange } = renderAutocomplete("br");
    await act(async () => {
      fireEvent.click(screen.getByRole("button", { name: "Clear selection" }));
    });
    expect(onChange).toHaveBeenLastCalledWith("");
  });

  it("hides the clear button when disabled or read-only", () => {
    renderAutocomplete("br", { disabled: true });
    expect(screen.queryByRole("button", { name: "Clear selection" })).toBeNull();
    cleanup();

    const { input } = renderAutocomplete("br", { readOnly: true });
    expect(screen.queryByRole("button", { name: "Clear selection" })).toBeNull();
    expect(input.readOnly).toBe(true);
  });

  it("marks the input invalid and required", () => {
    const onChange = vi.fn();
    const field = {
      key: "country",
      kind: "field",
      component: "autocomplete",
      props: { label: "Country", options: OPTIONS, required: true },
    } as FieldDescriptor;
    render(
      <I18nProvider>
        <FormField field={field} value="" onChange={onChange} error="This field is required" />
      </I18nProvider>,
    );
    const input = screen.getByRole("combobox", { name: /^Country/ });
    expect(input.getAttribute("aria-invalid")).toBe("true");
    expect(input.getAttribute("aria-required")).toBe("true");
    const describedBy = input.getAttribute("aria-describedby")!;
    expect(document.getElementById(describedBy)?.textContent).toBe("This field is required");
  });
});
