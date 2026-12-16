import { useState } from "react";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";

import "../setup";

import { FormPanelBlock } from "@/base/blocks/FormPanelBlock";
import { normalizeDurationUnits, splitDuration } from "@/base/form/fields/duration-units";
import { FormField, type FieldDescriptor } from "@/base/form/FormField";
import {
  EditablePanelContext,
  type EditablePanelContextValue,
} from "@/base/shell/partials/EditablePanelContext";
import { InlineEditablePanel } from "@/base/shell/partials/InlineEditablePanel";
import type { FormPanelBlockData, FormSchemaNode } from "@/contracts/block-data";
import { I18nProvider } from "@/i18n/I18nProvider";

import { block } from "../helpers";
import { mockRouter } from "../setup";

afterEach(() => cleanup());

function durationField(props: Record<string, unknown> = {}): FieldDescriptor {
  return {
    key: "length",
    kind: "field",
    component: "duration",
    props: { label: "Length", ...props },
  } as FieldDescriptor;
}

/** Renders the field with its value held in state, as a form does. */
function renderDuration(initial: unknown, props: Record<string, unknown> = {}) {
  const onChange = vi.fn();
  function Host() {
    const [value, setValue] = useState<unknown>(initial);
    return (
      <FormField
        field={durationField(props)}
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
    amount: screen.getByRole("spinbutton", { name: /^Length/ }) as HTMLInputElement,
    unit: screen.getByRole("combobox", { name: "Unit" }) as HTMLSelectElement,
  };
}

function unitLabel(select: HTMLSelectElement): string {
  return select.options[select.selectedIndex].text;
}

describe("duration field", () => {
  it("shows 7200 as 2 hours, and 3 hours reports 10800", () => {
    const { amount, unit, onChange } = renderDuration(7200);
    expect(amount.value).toBe("2");
    expect(unitLabel(unit)).toBe("hours");
    expect(onChange).not.toHaveBeenCalled();

    fireEvent.change(amount, { target: { value: "3" } });
    expect(onChange).toHaveBeenLastCalledWith(10800);
    expect(amount.value).toBe("3");
    expect(unitLabel(unit)).toBe("hours");
  });

  it("shows 90 as 90 seconds with the default units", () => {
    const { amount, unit } = renderDuration(90);
    expect(amount.value).toBe("90");
    expect(unitLabel(unit)).toBe("seconds");
  });

  it("shows 90 as 1.5 minutes when the units are minutes and hours", () => {
    const { amount, unit } = renderDuration(90, { units: [60, 3600] });
    expect(amount.value).toBe("1.5");
    expect(unitLabel(unit)).toBe("minutes");
    expect(Array.from(unit.options).map((o) => o.text)).toEqual(["minutes", "hours"]);
  });

  it("keeps the number and recomputes the seconds when the unit changes", () => {
    const { unit, amount, onChange } = renderDuration(7200);
    fireEvent.change(unit, { target: { value: "86400" } });
    expect(onChange).toHaveBeenLastCalledWith(172800);
    expect(amount.value).toBe("2");
    expect(unitLabel(unit)).toBe("days");
  });

  it("reports an empty number as null", () => {
    const { amount, onChange } = renderDuration(600);
    fireEvent.change(amount, { target: { value: "" } });
    expect(onChange).toHaveBeenLastCalledWith(null);
  });

  it("starts an empty value in defaultUnit, then minutes, then the smallest unit", () => {
    let field = renderDuration(null, { defaultUnit: 3600 });
    expect(field.amount.value).toBe("");
    expect(unitLabel(field.unit)).toBe("hours");
    cleanup();

    field = renderDuration(null);
    expect(unitLabel(field.unit)).toBe("minutes");
    cleanup();

    field = renderDuration("", { units: [3600, 86400], defaultUnit: 60 });
    expect(unitLabel(field.unit)).toBe("hours");
    fireEvent.change(field.amount, { target: { value: "1.5" } });
    expect(field.onChange).toHaveBeenLastCalledWith(5400);
  });

  it("falls back to every known unit when units are unknown or empty", () => {
    expect(normalizeDurationUnits(undefined)).toEqual([1, 60, 3600, 86400, 604800]);
    expect(normalizeDurationUnits([])).toEqual([1, 60, 3600, 86400, 604800]);
    expect(normalizeDurationUnits([7, 13])).toEqual([1, 60, 3600, 86400, 604800]);
    expect(normalizeDurationUnits([3600, 60, 60, 42])).toEqual([60, 3600]);

    const { unit } = renderDuration(null, { units: [5] });
    expect(unit.options).toHaveLength(5);
  });

  it("reads a numeric string", () => {
    const { amount, unit } = renderDuration("7200");
    expect(amount.value).toBe("2");
    expect(unitLabel(unit)).toBe("hours");
    expect(splitDuration("abc", [1, 60], undefined)).toEqual({ amount: "", unit: 60 });
  });

  it("shows the whole seconds it stores when a finer number is typed", () => {
    const { onChange, amount, unit } = renderDuration(null, { units: [1, 60] });
    fireEvent.change(unit, { target: { value: "1" } });
    fireEvent.change(amount, { target: { value: "1.5" } });
    expect(onChange).toHaveBeenLastCalledWith(2);
    expect(amount.value).toBe("2");
    expect(amount.getAttribute("step")).toBe("1");

    fireEvent.change(unit, { target: { value: "60" } });
    fireEvent.change(amount, { target: { value: "1.5" } });
    expect(onChange).toHaveBeenLastCalledWith(90);
    expect(amount.value).toBe("1.5");
    expect(amount.getAttribute("step")).toBe("any");
  });

  it("shows zero in the empty-value unit", () => {
    expect(splitDuration(0, [1, 60, 3600], 3600)).toEqual({ amount: "0", unit: 3600 });
  });

  it("follows a value replaced from outside", () => {
    const onChange = vi.fn();
    const field = durationField();
    const { rerender } = render(
      <I18nProvider>
        <FormField field={field} value={7200} onChange={onChange} />
      </I18nProvider>,
    );
    rerender(
      <I18nProvider>
        <FormField field={field} value={604800} onChange={onChange} />
      </I18nProvider>,
    );
    expect((screen.getByRole("spinbutton", { name: /^Length/ }) as HTMLInputElement).value).toBe(
      "1",
    );
    expect(unitLabel(screen.getByRole("combobox", { name: "Unit" }) as HTMLSelectElement)).toBe(
      "weeks",
    );
    expect(onChange).not.toHaveBeenCalled();
  });

  it("is a labelled group with a non-negative number input", () => {
    const { amount } = renderDuration(null, { required: true });
    expect(screen.getByRole("group", { name: /^Length/ })).toBeDefined();
    expect(amount.type).toBe("number");
    expect(amount.min).toBe("0");
    expect(amount.getAttribute("aria-required")).toBe("true");
  });

  it("makes the number read-only and the unit disabled in readOnly", () => {
    const { amount, unit } = renderDuration(60, { readOnly: true });
    expect(amount.readOnly).toBe(true);
    expect(unit.disabled).toBe(true);
    cleanup();

    const disabled = renderDuration(60, { disabled: true });
    expect(disabled.amount.disabled).toBe(true);
    expect(disabled.unit.disabled).toBe(true);
  });
});

describe("duration initial value in forms", () => {
  afterEach(() => vi.clearAllMocks());

  function schema(required: boolean): FormSchemaNode[] {
    return [
      {
        kind: "field",
        key: "length",
        component: "duration",
        props: { label: "Length", required },
      },
    ];
  }

  function renderPanel(required: boolean, values: Record<string, unknown>): void {
    const data: FormPanelBlockData = {
      action: "/api/sessions",
      method: "post",
      schema: schema(required),
      values,
      errors: {},
      meta: { submitLabel: "Save", validation: "both" },
    };
    render(
      <I18nProvider>
        <FormPanelBlock block={block("form_panel", `duration-${String(required)}`, data)} />
      </I18nProvider>,
    );
  }

  it("submits an optional duration the host left out as null", async () => {
    renderPanel(false, {});
    fireEvent.submit(screen.getByRole("form"));
    await waitFor(() => expect(mockRouter.post).toHaveBeenCalledTimes(1));
    expect(mockRouter.post).toHaveBeenCalledWith(
      "/api/sessions",
      expect.objectContaining({ length: null }),
      expect.any(Object),
    );
  });

  it("submits an optional duration the host sent as null", async () => {
    renderPanel(false, { length: null });
    fireEvent.submit(screen.getByRole("form"));
    await waitFor(() => expect(mockRouter.post).toHaveBeenCalledTimes(1));
    expect(mockRouter.post).toHaveBeenCalledWith(
      "/api/sessions",
      expect.objectContaining({ length: null }),
      expect.any(Object),
    );
  });

  it("asks for a required duration", async () => {
    renderPanel(true, {});
    fireEvent.submit(screen.getByRole("form"));
    expect(await screen.findByText("This field is required.")).toBeDefined();
    expect(mockRouter.post).not.toHaveBeenCalled();
  });

  it("submits a duration the host sent as a numeric string as its number", async () => {
    renderPanel(true, { length: "7200" });
    expect((screen.getByRole("spinbutton", { name: /^Length/ }) as HTMLInputElement).value).toBe(
      "2",
    );
    fireEvent.submit(screen.getByRole("form"));
    await waitFor(() => expect(mockRouter.post).toHaveBeenCalledTimes(1));
    expect(mockRouter.post).toHaveBeenCalledWith(
      "/api/sessions",
      expect.objectContaining({ length: 7200 }),
      expect.any(Object),
    );
    expect(screen.queryByText("This field is required.")).toBeNull();
  });

  function renderInline(required: boolean): EditablePanelContextValue {
    const ctx: EditablePanelContextValue = {
      selectedId: "session-1",
      selectedType: null,
      open: vi.fn(),
      close: vi.fn(),
      enabled: true,
      isOpen: true,
      descriptor: {
        title: "Session",
        submitLabel: "Save",
        schema: schema(required),
        values: { length: null },
      },
      loading: false,
      saving: false,
      submit: vi.fn(),
      width: 440,
    };
    render(
      <I18nProvider>
        <EditablePanelContext.Provider value={ctx}>
          <InlineEditablePanel />
        </EditablePanelContext.Provider>
      </I18nProvider>,
    );
    return ctx;
  }

  it("saves an empty inline panel duration as null", () => {
    const ctx = renderInline(false);
    expect((screen.getByRole("spinbutton", { name: /^Length/ }) as HTMLInputElement).value).toBe(
      "",
    );
    fireEvent.click(screen.getByText("Save"));
    expect(ctx.submit).toHaveBeenCalledWith(expect.objectContaining({ length: null }));
    cleanup();

    const required = renderInline(true);
    fireEvent.click(screen.getByText("Save"));
    expect(required.submit).not.toHaveBeenCalled();
    expect(screen.getByText("This field is required.")).toBeDefined();
  });
});

describe("new field types in the inline panel", () => {
  afterEach(() => vi.clearAllMocks());

  function schema(required: boolean): FormSchemaNode[] {
    return [
      { kind: "field", key: "t", component: "time", props: { label: "Start", required } },
      { kind: "field", key: "d", component: "duration", props: { label: "Length", required } },
      { kind: "field", key: "a", component: "autocomplete", props: { label: "Pick", required } },
      { kind: "field", key: "r", component: "richtext", props: { label: "Notes", required } },
    ] as FormSchemaNode[];
  }

  function renderInline(required: boolean, values: Record<string, unknown>) {
    const ctx: EditablePanelContextValue = {
      selectedId: "session-1",
      selectedType: null,
      open: vi.fn(),
      close: vi.fn(),
      enabled: true,
      isOpen: true,
      descriptor: { title: "Session", submitLabel: "Save", schema: schema(required), values },
      loading: false,
      saving: false,
      submit: vi.fn(),
      width: 440,
    };
    render(
      <I18nProvider>
        <EditablePanelContext.Provider value={ctx}>
          <InlineEditablePanel />
        </EditablePanelContext.Provider>
      </I18nProvider>,
    );
    return ctx;
  }

  for (const [name, values] of [
    ["left out", {}],
    ["sent as null", { t: null, d: null, a: null, r: null }],
  ] as const) {
    it(`saves optional fields the host ${name}`, () => {
      const ctx = renderInline(false, values);
      fireEvent.click(screen.getByText("Save"));
      expect(ctx.submit).toHaveBeenCalledWith({ t: "", d: null, a: "", r: "" });
    });

    it(`asks for required fields the host ${name}`, () => {
      const ctx = renderInline(true, values);
      fireEvent.click(screen.getByText("Save"));
      expect(ctx.submit).not.toHaveBeenCalled();
      expect(screen.getAllByText("This field is required.")).toHaveLength(4);
    });
  }
});
