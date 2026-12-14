import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";

import "../setup";

import { FormField, type FieldDescriptor } from "@/base/form/FormField";
import { I18nProvider } from "@/i18n/I18nProvider";

afterEach(() => cleanup());

function renderTime(
  value: unknown,
  props: Record<string, unknown> = {},
  error?: string,
): { onChange: ReturnType<typeof vi.fn>; input: HTMLInputElement } {
  const onChange = vi.fn();
  const field = {
    key: "starts",
    kind: "field",
    component: "time",
    props: { label: "Starts at", ...props },
  } as FieldDescriptor;
  render(
    <I18nProvider>
      <FormField field={field} value={value} onChange={onChange} error={error} />
    </I18nProvider>,
  );
  return { onChange, input: screen.getByLabelText(/^Starts at/) as HTMLInputElement };
}

describe("time field", () => {
  it("is a time input that the label focuses", () => {
    const { input } = renderTime("");
    expect(input.tagName).toBe("INPUT");
    expect(input.type).toBe("time");
    expect(input.placeholder).toBe("HH:MM");
  });

  it("shows 'HH:mm' and reports edits as 'HH:mm'", () => {
    const { input, onChange } = renderTime("14:30");
    expect(input.value).toBe("14:30");
    fireEvent.change(input, { target: { value: "09:05" } });
    expect(onChange).toHaveBeenCalledWith("09:05");
  });

  it("shows a stored 'HH:mm:ss' value as 'HH:mm' without reporting a change", () => {
    const { input, onChange } = renderTime("14:30:00");
    expect(input.value).toBe("14:30");
    expect(onChange).not.toHaveBeenCalled();
  });

  it("drops seconds a browser may report", () => {
    const { input, onChange } = renderTime("");
    fireEvent.change(input, { target: { value: "08:15:30" } });
    expect(onChange).toHaveBeenCalledWith("08:15");
  });

  it("shows null as empty and reports a cleared field as ''", () => {
    expect(renderTime(null).input.value).toBe("");
    cleanup();

    const { input, onChange } = renderTime("10:00");
    fireEvent.change(input, { target: { value: "" } });
    expect(onChange).toHaveBeenLastCalledWith("");
  });

  it("uses the host placeholder when one is sent", () => {
    const { input } = renderTime("", { placeholder: "Pick a time" });
    expect(input.placeholder).toBe("Pick a time");
  });

  it("honours disabled and readOnly", () => {
    const { input } = renderTime("10:00", { disabled: true });
    expect(input.disabled).toBe(true);
    cleanup();

    const readOnly = renderTime("10:00", { readOnly: true });
    expect(readOnly.input.readOnly).toBe(true);
  });

  it("marks the input invalid and points at the error", () => {
    const { input } = renderTime("", { required: true }, "This field is required.");
    expect(input.getAttribute("aria-invalid")).toBe("true");
    expect(input.getAttribute("aria-required")).toBe("true");
    const describedBy = input.getAttribute("aria-describedby")!;
    expect(document.getElementById(describedBy)?.textContent).toBe("This field is required.");
  });
});
