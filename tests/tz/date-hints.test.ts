import { describe, expect, it } from "vitest";

import {
  clampTime,
  isDayDisabled,
  keepsSeconds,
  resolveDateHints,
  secondsOfDay,
  timeInputStep,
} from "@/base/form/fields/date-hints";
import { localDay } from "@/base/utils/local-day";

// This file runs in UTC and again in America/Sao_Paulo and America/New_York
// (vitest projects). West of Greenwich, new Date("2026-03-10") is the evening
// of 9 March; the hints are read from local components instead.
const day = (y: number, m: number, d: number) => localDay(y, m, d) as Date;

describe("time zone of the run", () => {
  it("is the zone of the vitest project", () => {
    const offset = new Date(2026, 0, 15).getTimezoneOffset();
    if (process.env.TZ === "UTC") expect(offset).toBe(0);
    else expect(offset).toBeGreaterThan(0);
  });
});

describe("day bounds", () => {
  it("enables the min day and disables the day before", () => {
    const hints = resolveDateHints({ min: "2026-03-10", max: "2026-03-20" }, "date");
    expect(isDayDisabled(day(2026, 3, 10), hints, "date")).toBe(false);
    expect(isDayDisabled(day(2026, 3, 9), hints, "date")).toBe(true);
    expect(isDayDisabled(day(2026, 3, 20), hints, "date")).toBe(false);
    expect(isDayDisabled(day(2026, 3, 21), hints, "date")).toBe(true);
  });

  it("keeps the bounds on the days the US clocks change (2026-03-08, 2026-11-01)", () => {
    const spring = resolveDateHints({ min: "2026-03-08", max: "2026-03-08" }, "date");
    expect(isDayDisabled(day(2026, 3, 7), spring, "date")).toBe(true);
    expect(isDayDisabled(day(2026, 3, 8), spring, "date")).toBe(false);
    expect(isDayDisabled(day(2026, 3, 9), spring, "date")).toBe(true);
    const autumn = resolveDateHints(
      { min: "2026-11-01T01:30", max: "2026-11-02T00:00" },
      "datetime",
    );
    expect(isDayDisabled(day(2026, 10, 31), autumn, "datetime")).toBe(true);
    expect(isDayDisabled(day(2026, 11, 1), autumn, "datetime")).toBe(false);
    expect(isDayDisabled(day(2026, 11, 2), autumn, "datetime")).toBe(false);
    expect(isDayDisabled(day(2026, 11, 3), autumn, "datetime")).toBe(true);
  });

  it("reads the day of a datetime bound and keeps its time", () => {
    const hints = resolveDateHints(
      { min: "2026-03-10T08:30", max: "2026-03-12T18:00:30" },
      "datetime",
    );
    expect(hints.minTime).toBe("08:30");
    expect(hints.maxTime).toBe("18:00:30");
    expect(isDayDisabled(day(2026, 3, 9), hints, "datetime")).toBe(true);
    expect(isDayDisabled(day(2026, 3, 13), hints, "datetime")).toBe(true);
  });

  it("keeps years 0001 to 0099", () => {
    const hints = resolveDateHints({ min: "0050-06-15" }, "date");
    expect(hints.minDay?.getFullYear()).toBe(50);
    expect(isDayDisabled(day(50, 6, 14), hints, "date")).toBe(true);
    expect(isDayDisabled(day(50, 6, 15), hints, "date")).toBe(false);
    expect(isDayDisabled(day(1950, 6, 14), hints, "date")).toBe(false);
  });
});

describe("date step grid", () => {
  it("starts at min, across the US clock changes", () => {
    const hints = resolveDateHints({ min: "2026-03-06", step: 2 }, "date");
    expect(isDayDisabled(day(2026, 3, 8), hints, "date")).toBe(false);
    expect(isDayDisabled(day(2026, 3, 9), hints, "date")).toBe(true);
    const autumn = resolveDateHints({ min: "2026-10-30", step: 3 }, "date");
    expect(isDayDisabled(day(2026, 11, 2), autumn, "date")).toBe(false);
    expect(isDayDisabled(day(2026, 11, 1), autumn, "date")).toBe(true);
  });

  it("starts at 1970-01-01 without min, like the HTML input", () => {
    const hints = resolveDateHints({ step: 2 }, "date");
    expect(isDayDisabled(day(1970, 1, 1), hints, "date")).toBe(false);
    expect(isDayDisabled(day(1970, 1, 2), hints, "date")).toBe(true);
    // 2026-01-01 is day 20454 since the epoch: even, so on the grid.
    expect(isDayDisabled(day(2026, 1, 1), hints, "date")).toBe(false);
    expect(isDayDisabled(day(1969, 12, 31), hints, "date")).toBe(true);
  });

  it("does not apply a datetime step to the days", () => {
    const hints = resolveDateHints({ min: "2026-01-01T00:00", step: 172800 }, "datetime");
    expect(isDayDisabled(day(2026, 1, 2), hints, "datetime")).toBe(false);
  });
});

describe("time input step and clamp", () => {
  it("passes the step only when its grid from 00:00 matches the grid from min", () => {
    expect(timeInputStep(resolveDateHints({ step: 900 }, "datetime"))).toBe(900);
    expect(
      timeInputStep(resolveDateHints({ min: "2026-03-10T08:30", step: 900 }, "datetime")),
    ).toBe(900);
    // min 08:30 with an hourly step: the grid is 09:30, 10:30... — not 09:00.
    expect(
      timeInputStep(resolveDateHints({ min: "2026-03-10T08:30", step: 3600 }, "datetime")),
    ).toBeUndefined();
    // 7 seconds does not divide a day.
    expect(timeInputStep(resolveDateHints({ step: 7 }, "datetime"))).toBeUndefined();
    expect(timeInputStep(resolveDateHints({}, "datetime"))).toBeUndefined();
  });

  it("clamps the time to the bounds of the day it is set on", () => {
    const hints = resolveDateHints(
      { min: "2026-03-10T08:30", max: "2026-03-12T18:00" },
      "datetime",
    );
    expect(clampTime("07:00", day(2026, 3, 10), hints)).toBe("08:30");
    expect(clampTime("09:00", day(2026, 3, 10), hints)).toBe("09:00");
    expect(clampTime("19:00", day(2026, 3, 12), hints)).toBe("18:00");
    expect(clampTime("07:00", day(2026, 3, 11), hints)).toBe("07:00");
  });
});

describe("resolveDateHints", () => {
  it("ignores a bound out of the format of the mode or out of range", () => {
    expect(resolveDateHints({ min: "2026-01-01T10:00" }, "date").minDay).toBeUndefined();
    expect(resolveDateHints({ min: "2026-01-01" }, "datetime").minDay).toBeUndefined();
    expect(resolveDateHints({ min: "2026-02-30" }, "date").minDay).toBeUndefined();
    expect(resolveDateHints({ min: "0000-01-01" }, "date").minDay).toBeUndefined();
    expect(resolveDateHints({ min: 20260101 }, "date").minDay).toBeUndefined();
    expect(resolveDateHints({ min: "2026-01-01T24:00" }, "datetime").minDay).toBeUndefined();
    expect(resolveDateHints({ min: "2026-01-01T23:60" }, "datetime").minDay).toBeUndefined();
    expect(resolveDateHints({ min: "2026-01-01T23:59:60" }, "datetime").minDay).toBeUndefined();
  });

  it("reads seconds of the day", () => {
    expect(secondsOfDay("08:30")).toBe(30600);
    expect(secondsOfDay("23:59:59")).toBe(86399);
    expect(secondsOfDay("24:00")).toBeUndefined();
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
