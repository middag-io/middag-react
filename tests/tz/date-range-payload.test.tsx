import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";

import "../setup";

import {
  fromDateRangeValue,
  toCalendarDate,
  toDateRangePayload,
} from "@/base/form/fields/date-range-value";
// Runs in UTC, America/Sao_Paulo and America/New_York (vitest projects). In
// the two zones west of Greenwich, local midnight is a UTC instant of the
// same day at 03:00/05:00, so toISOString() and the calendar day disagree on
// the time and, for the last hours of a day, on the day itself.

import { DateRangeField } from "@/base/form/fields/DateRangeField";
import { I18nProvider } from "@/i18n/I18nProvider";

afterEach(() => cleanup());

describe("date_range wire format", () => {
  it("runs in the zone of its project", () => {
    const offset = new Date(2026, 11, 11).getTimezoneOffset();
    if (process.env.TZ === "UTC") expect(offset).toBe(0);
    else expect(offset).toBeGreaterThan(0);
  });

  it("sends both ends as YYYY-MM-DD, the local calendar day picked", () => {
    const payload = toDateRangePayload({
      period: "day",
      operator: "between",
      startDate: new Date(2026, 11, 11),
      endDate: new Date(2026, 11, 31, 23, 30),
    });
    expect(payload).toEqual({
      period: "day",
      operator: "between",
      startDate: "2026-12-11",
      endDate: "2026-12-31",
    });
  });

  it("never sends the UTC instant", () => {
    const lateEvening = new Date(2026, 11, 31, 23, 30);
    expect(toCalendarDate(lateEvening)).toBe("2026-12-31");
    if (process.env.TZ !== "UTC") {
      // The instant names the next day in UTC; the wire must not.
      expect(lateEvening.toISOString().slice(0, 10)).toBe("2027-01-01");
    }
  });

  it("leaves out the dates the selector has not set", () => {
    expect(toDateRangePayload({ period: "year", operator: "is", year: 2026 })).toEqual({
      period: "year",
      operator: "is",
      year: 2026,
    });
  });

  it("reads YYYY-MM-DD back as local midnight of that day", () => {
    const value = fromDateRangeValue({
      period: "day",
      operator: "between",
      startDate: "2026-12-11",
      endDate: "2026-12-15",
    });
    expect(value?.startDate?.getFullYear()).toBe(2026);
    expect(value?.startDate?.getMonth()).toBe(11);
    expect(value?.startDate?.getDate()).toBe(11);
    expect(value?.startDate?.getHours()).toBe(0);
    expect(value?.endDate?.getDate()).toBe(15);
    expect(toDateRangePayload(value!)).toMatchObject({
      startDate: "2026-12-11",
      endDate: "2026-12-15",
    });
  });

  it("keeps an older ISO instant readable", () => {
    const value = fromDateRangeValue({
      period: "day",
      operator: "is",
      startDate: "2026-12-11T03:00:00.000Z",
    });
    expect(value?.startDate?.toISOString()).toBe("2026-12-11T03:00:00.000Z");
  });

  it("reads no value from something that is not an object", () => {
    expect(fromDateRangeValue(undefined)).toBeUndefined();
    expect(fromDateRangeValue("2026-12-11")).toBeUndefined();
  });

  it("emits YYYY-MM-DD from the field when the user types a date", () => {
    const onChange = vi.fn();
    render(
      <I18nProvider>
        <DateRangeField id="range" value={undefined} onChange={onChange} />
      </I18nProvider>,
    );
    fireEvent.change(screen.getByRole("textbox"), { target: { value: "2026-12-11" } });
    expect(onChange).toHaveBeenLastCalledWith(
      expect.objectContaining({ period: "day", startDate: "2026-12-11" }),
    );
    const sent = onChange.mock.lastCall?.[0] as Record<string, unknown>;
    expect(typeof sent.startDate).toBe("string");
  });
});
