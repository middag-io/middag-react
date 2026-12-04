import { cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";

import "../setup";

// Runs in UTC, America/Sao_Paulo and America/New_York (vitest projects).

import { DateField } from "@/base/form/fields/DateField";
import { FormFieldNodeSchema } from "@/contracts/generated/schemas";
import { I18nProvider } from "@/i18n/I18nProvider";

afterEach(() => cleanup());

function renderDate(props: Record<string, unknown>) {
  const onChange = vi.fn();
  render(
    <I18nProvider>
      <DateField id="when" value="" onChange={onChange} mode="date" {...props} />
    </I18nProvider>,
  );
  fireEvent.click(document.getElementById("when") as HTMLElement);
  return { onChange, grid: screen.getByRole("grid") };
}

/** The day button of a day of the shown month (outside days excluded). */
function dayButton(grid: HTMLElement, date: string): HTMLButtonElement {
  const cell = grid.querySelector(`[data-day="${date}"]`) as HTMLElement | null;
  if (!cell) throw new Error(`no cell for ${date}`);
  return within(cell).getByRole("button") as HTMLButtonElement;
}

describe("DateField hints", () => {
  it("disables the days out of min and max", () => {
    const { grid } = renderDate({ value: "2026-03-15", min: "2026-03-10", max: "2026-03-20" });
    expect(dayButton(grid, "2026-03-09").disabled).toBe(true);
    expect(dayButton(grid, "2026-03-10").disabled).toBe(false);
    expect(dayButton(grid, "2026-03-20").disabled).toBe(false);
    expect(dayButton(grid, "2026-03-21").disabled).toBe(true);
  });

  it("disables the days off the step grid of a date field", () => {
    const { grid } = renderDate({ value: "2026-03-01", min: "2026-03-01", step: 7 });
    expect(dayButton(grid, "2026-03-08").disabled).toBe(false);
    expect(dayButton(grid, "2026-03-09").disabled).toBe(true);
  });

  it("gives the native time input the step, and min on the day of the bound", () => {
    renderDate({
      mode: "datetime",
      value: "2026-03-10T09:00:00",
      min: "2026-03-10T08:30:15",
      max: "2026-03-12T18:00",
      step: 15,
    });
    const time = document.querySelector('input[type="time"]') as HTMLInputElement;
    expect(time.step).toBe("15");
    expect(time.min).toBe("08:30:15");
    expect(time.max).toBe("");
    // The seconds of the value are kept when the step is under a minute.
    expect(time.value).toBe("09:00:00");
  });

  it("leaves the time bound off on another day and does not grid the days of a datetime", () => {
    const { grid } = renderDate({
      mode: "datetime",
      value: "2026-03-11T09:00",
      min: "2026-03-10T08:30",
      step: 172800,
    });
    const time = document.querySelector('input[type="time"]') as HTMLInputElement;
    expect(time.min).toBe("");
    expect(time.value).toBe("09:00");
    expect(dayButton(grid, "2026-03-11").disabled).toBe(false);
  });
});

describe("DateField time on a day change and the time step", () => {
  it("clamps the kept time to the time of min on the day of min", () => {
    const { grid, onChange } = renderDate({
      mode: "datetime",
      value: "2026-03-11T07:00",
      min: "2026-03-10T08:30",
      max: "2026-03-12T18:00",
    });
    fireEvent.click(dayButton(grid, "2026-03-10"));
    expect(onChange).toHaveBeenLastCalledWith("2026-03-10T08:30");
    // On the day of max, a time under the time of max is kept.
    fireEvent.click(dayButton(grid, "2026-03-12"));
    expect(onChange).toHaveBeenLastCalledWith("2026-03-12T07:00");
  });

  it("clamps the kept time to the time of max on the day of max", () => {
    const { grid, onChange } = renderDate({
      mode: "datetime",
      value: "2026-03-11T19:00",
      min: "2026-03-10T08:30",
      max: "2026-03-12T18:00",
    });
    fireEvent.click(dayButton(grid, "2026-03-12"));
    expect(onChange).toHaveBeenLastCalledWith("2026-03-12T18:00");
  });

  it("omits the step when the grid from 00:00 would differ from the grid from min", () => {
    renderDate({
      mode: "datetime",
      value: "2026-03-11T09:30",
      min: "2026-03-10T08:30",
      step: 3600,
    });
    const time = document.querySelector('input[type="time"]') as HTMLInputElement;
    expect(time.getAttribute("step")).toBeNull();
  });
});

describe("generated FormFieldNodeSchema", () => {
  it("keeps the date hints beside the base props", () => {
    const parsed = FormFieldNodeSchema.parse({
      kind: "field",
      key: "when",
      component: "date",
      props: { label: "When", min: "2026-01-01", max: "2026-12-31", step: 7 },
    });
    expect(parsed.props).toEqual({ label: "When", min: "2026-01-01", max: "2026-12-31", step: 7 });
  });

  it("refuses a malformed hint", () => {
    const node = { kind: "field", key: "when", component: "date" };
    expect(
      FormFieldNodeSchema.safeParse({ ...node, props: { label: "L", min: 20260101 } }).success,
    ).toBe(false);
    expect(
      FormFieldNodeSchema.safeParse({ ...node, props: { label: "L", max: "tomorrow" } }).success,
    ).toBe(false);
    expect(FormFieldNodeSchema.safeParse({ ...node, props: { label: "L", step: 0 } }).success).toBe(
      false,
    );
  });

  it("leaves a branch with only the base $ref as before", () => {
    const parsed = FormFieldNodeSchema.parse({
      kind: "field",
      key: "agree",
      component: "checkbox",
      props: { label: "Agree", min: "2026-01-01" },
    });
    // The base object strips an unknown key, as it did in rc.7.
    expect(parsed.props).toEqual({ label: "Agree" });
  });
});
