import { afterAll, beforeAll, describe, expect, it } from "vitest";

import {
  isDayDisabled,
  keepsSeconds,
  localDay,
  resolveDateHints,
} from "@/base/form/fields/date-hints";

// The bounds are read from local components. West of Greenwich,
// new Date("2026-03-10") is the evening of 9 March, so this suite runs in -03.
const previousTz = process.env.TZ;
beforeAll(() => {
  process.env.TZ = "America/Sao_Paulo";
});
afterAll(() => {
  process.env.TZ = previousTz;
});

const day = (y: number, m: number, d: number) => localDay(y, m, d) as Date;

describe("date hints in America/Sao_Paulo", () => {
  it("runs in the -03 zone", () => {
    expect(new Date(2026, 2, 10).getTimezoneOffset()).toBe(180);
  });

  it("enables the min day and disables the day before", () => {
    const hints = resolveDateHints({ min: "2026-03-10", max: "2026-03-20" }, "date");
    expect(isDayDisabled(day(2026, 3, 10), hints, "date")).toBe(false);
    expect(isDayDisabled(day(2026, 3, 9), hints, "date")).toBe(true);
    expect(isDayDisabled(day(2026, 3, 20), hints, "date")).toBe(false);
    expect(isDayDisabled(day(2026, 3, 21), hints, "date")).toBe(true);
  });

  it("reads the day of a datetime bound and keeps its time", () => {
    const hints = resolveDateHints(
      { min: "2026-03-10T08:30", max: "2026-03-12T18:00:30" },
      "datetime",
    );
    expect(hints.minTime).toBe("08:30");
    expect(hints.maxTime).toBe("18:00:30");
    expect(isDayDisabled(day(2026, 3, 10), hints, "datetime")).toBe(false);
    expect(isDayDisabled(day(2026, 3, 9), hints, "datetime")).toBe(true);
    expect(isDayDisabled(day(2026, 3, 13), hints, "datetime")).toBe(true);
  });

  it("counts the step grid on calendar days across a DST change", () => {
    // Brazil has no DST since 2019; the day count is calendar-based anyway.
    const hints = resolveDateHints({ min: "2026-10-30", step: 3 }, "date");
    expect(isDayDisabled(day(2026, 11, 2), hints, "date")).toBe(false);
    expect(isDayDisabled(day(2026, 11, 3), hints, "date")).toBe(true);
  });
});

describe("date step grid", () => {
  it("starts at min", () => {
    const hints = resolveDateHints({ min: "2026-01-01", step: 7 }, "date");
    expect(isDayDisabled(day(2026, 1, 8), hints, "date")).toBe(false);
    expect(isDayDisabled(day(2026, 1, 9), hints, "date")).toBe(true);
  });

  it("starts at 1970-01-01 without min, like the HTML input", () => {
    const hints = resolveDateHints({ step: 2 }, "date");
    expect(isDayDisabled(day(1970, 1, 1), hints, "date")).toBe(false);
    expect(isDayDisabled(day(1970, 1, 2), hints, "date")).toBe(true);
    // 2026-01-01 is day 20454 since the epoch: even, so on the grid.
    expect(isDayDisabled(day(2026, 1, 1), hints, "date")).toBe(false);
    expect(isDayDisabled(day(2026, 1, 2), hints, "date")).toBe(true);
    expect(isDayDisabled(day(1969, 12, 31), hints, "date")).toBe(true);
  });

  it("does not apply a datetime step to the days", () => {
    const hints = resolveDateHints({ min: "2026-01-01T00:00", step: 172800 }, "datetime");
    expect(isDayDisabled(day(2026, 1, 2), hints, "datetime")).toBe(false);
  });
});

describe("resolveDateHints", () => {
  it("ignores a bound out of the format of the mode", () => {
    expect(resolveDateHints({ min: "2026-01-01T10:00" }, "date").minDay).toBeUndefined();
    expect(resolveDateHints({ min: "2026-01-01" }, "datetime").minDay).toBeUndefined();
    expect(resolveDateHints({ min: "2026-02-30" }, "date").minDay).toBeUndefined();
    expect(resolveDateHints({ min: "0000-01-01" }, "date").minDay).toBeUndefined();
    expect(resolveDateHints({ min: 20260101 }, "date").minDay).toBeUndefined();
  });

  it("keeps a valid step and drops an invalid one", () => {
    expect(resolveDateHints({ step: 2 }, "date").step).toBe(2);
    expect(resolveDateHints({ step: 1.5 }, "date").step).toBeUndefined();
    expect(resolveDateHints({ step: 0.5 }, "datetime").step).toBe(0.5);
    expect(resolveDateHints({ step: 0 }, "datetime").step).toBeUndefined();
    expect(resolveDateHints({ step: Infinity }, "datetime").step).toBeUndefined();
    expect(resolveDateHints({ step: "60" }, "datetime").step).toBeUndefined();
  });

  it("keeps seconds for a step under a minute or a bound with seconds", () => {
    expect(keepsSeconds(resolveDateHints({ step: 30 }, "datetime"))).toBe(true);
    expect(keepsSeconds(resolveDateHints({ step: 900 }, "datetime"))).toBe(false);
    expect(keepsSeconds(resolveDateHints({ min: "2026-01-01T08:00:15" }, "datetime"))).toBe(true);
    expect(keepsSeconds(resolveDateHints({}, "datetime"))).toBe(false);
  });
});
