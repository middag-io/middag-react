/**
 * date-hints — the HTML5 date hints (`min`, `max`, `step`) of a date or
 * datetime field, read for the Calendar and the native time input.
 *
 * The contract gives the hints in the format of the native input: ISO dates
 * (`YYYY-MM-DD`) for `date`, ISO local date-times (`YYYY-MM-DDTHH:MM[:SS]`)
 * for `datetime`; `step` in days for `date`, in seconds for `datetime`. The
 * renderer decides the form: the day is picked on a Calendar, so the bounds
 * disable days; the time is a native `<input type="time">`, which carries the
 * attributes. The server still validates the submission.
 *
 * Dates are built from their local components (`new Date(y, m - 1, d)`), never
 * with `new Date("YYYY-MM-DD")`, which reads the string as UTC and gives the
 * previous day west of Greenwich.
 */

export interface DateHints {
  min?: unknown;
  max?: unknown;
  step?: unknown;
}

export interface ResolvedDateHints {
  /** First selectable day (local midnight). */
  minDay?: Date;
  /** Last selectable day (local midnight). */
  maxDay?: Date;
  /** Time of the `min` bound (`HH:MM` or `HH:MM:SS`), datetime only. */
  minTime?: string;
  /** Time of the `max` bound, datetime only. */
  maxTime?: string;
  /** Step in days (date) or seconds (datetime). */
  step?: number;
}

const DATE = /^(\d{4})-(\d{2})-(\d{2})$/;
const DATETIME = /^(\d{4})-(\d{2})-(\d{2})T(\d{2}:\d{2}(?::\d{2})?)$/;

const DAY_MS = 86_400_000;
const DAY_SECONDS = 86_400;

/** A local-midnight Date for Y-M-D, or undefined when the date does not exist. */
export function localDay(y: number, m: number, d: number): Date | undefined {
  if (y < 1) return undefined;
  const date = new Date(y, m - 1, d);
  // Years below 100 are mapped to 19xx by the constructor; set it back.
  date.setFullYear(y);
  return date.getFullYear() === y && date.getMonth() === m - 1 && date.getDate() === d
    ? date
    : undefined;
}

function bound(
  value: unknown,
  mode: "date" | "datetime",
): { day: Date; time?: string } | undefined {
  if (typeof value !== "string") return undefined;
  const match = (mode === "date" ? DATE : DATETIME).exec(value);
  if (!match) return undefined;
  const day = localDay(Number(match[1]), Number(match[2]), Number(match[3]));
  if (!day) return undefined;
  if (match[4] !== undefined && secondsOfDay(match[4]) === undefined) return undefined;
  return { day, time: match[4] };
}

/** Read the hints of a field; a hint out of the format of the mode is ignored. */
export function resolveDateHints(hints: DateHints, mode: "date" | "datetime"): ResolvedDateHints {
  const min = bound(hints.min, mode);
  const max = bound(hints.max, mode);
  const step =
    typeof hints.step === "number" && Number.isFinite(hints.step) && hints.step > 0
      ? hints.step
      : undefined;
  return {
    minDay: min?.day,
    maxDay: max?.day,
    minTime: min?.time,
    maxTime: max?.time,
    step: mode === "date" && step !== undefined && !Number.isInteger(step) ? undefined : step,
  };
}

/** Days since 1970-01-01 of a calendar date (no DST drift, years 0001-0099 kept). */
function utcDayNumber(y: number, m: number, d: number): number {
  const utc = new Date(0);
  // setUTCFullYear keeps years below 100; Date.UTC would map them to 19xx.
  utc.setUTCFullYear(y, m, d);
  return Math.round(utc.getTime() / DAY_MS);
}

/** Days since 1970-01-01 of the local calendar day of `day`. */
function dayNumber(day: Date): number {
  return utcDayNumber(day.getFullYear(), day.getMonth(), day.getDate());
}

/** The HTML step base of a date input without `min`: 1970-01-01. */
const EPOCH_DAY = utcDayNumber(1970, 0, 1);

/** Seconds since midnight of `HH:MM[:SS]`, or undefined when out of range. */
export function secondsOfDay(time: string): number | undefined {
  const match = /^(\d{2}):(\d{2})(?::(\d{2}))?$/.exec(time);
  if (!match) return undefined;
  const [h, m, s] = [Number(match[1]), Number(match[2]), Number(match[3] ?? "0")];
  return h > 23 || m > 59 || s > 59 ? undefined : h * 3600 + m * 60 + s;
}

/** Same calendar day. */
export function sameDay(a: Date, b: Date): boolean {
  return (
    a.getFullYear() === b.getFullYear() &&
    a.getMonth() === b.getMonth() &&
    a.getDate() === b.getDate()
  );
}

/**
 * Whether a day is out of the hints. The step grid applies to `date` only: a
 * datetime step counts seconds of the full instant, not days. Like the HTML
 * input, the grid starts at `min`, or at 1970-01-01 without `min`.
 */
export function isDayDisabled(
  day: Date,
  hints: ResolvedDateHints,
  mode: "date" | "datetime",
): boolean {
  const n = dayNumber(day);
  if (hints.minDay && n < dayNumber(hints.minDay)) return true;
  if (hints.maxDay && n > dayNumber(hints.maxDay)) return true;
  if (mode === "date" && hints.step !== undefined && hints.step > 1) {
    const base = hints.minDay ? dayNumber(hints.minDay) : EPOCH_DAY;
    return (((n - base) % hints.step) + hints.step) % hints.step !== 0;
  }
  return false;
}

/** Whether the time input keeps seconds: a step that is not a whole minute, or a bound with seconds. */
export function keepsSeconds(hints: ResolvedDateHints): boolean {
  if (hints.step !== undefined && hints.step % 60 !== 0) return true;
  return [hints.minTime, hints.maxTime].some((time) => time !== undefined && time.length === 8);
}

/**
 * The step of the native time input, or undefined to omit it. The input counts
 * its grid from `min`, but the time input only carries `min` on the day of the
 * bound; on other days its grid starts at 00:00. Both grids agree only when the
 * step divides a day and the time of `min` is on the grid; otherwise the step
 * is left out and the server checks the instant.
 */
export function timeInputStep(hints: ResolvedDateHints): number | undefined {
  const step = hints.step;
  if (step === undefined || DAY_SECONDS % step !== 0) return undefined;
  if (hints.minTime !== undefined && (secondsOfDay(hints.minTime) ?? 0) % step !== 0) {
    return undefined;
  }
  return step;
}

/**
 * Clamp a time to the bounds of the day it is set on: not before the time of
 * `min` on the day of `min`, not after the time of `max` on the day of `max`.
 */
export function clampTime(time: string, day: Date, hints: ResolvedDateHints): string {
  const at = secondsOfDay(time);
  if (at === undefined) return time;
  if (hints.minDay && hints.minTime && sameDay(day, hints.minDay)) {
    const min = secondsOfDay(hints.minTime);
    if (min !== undefined && at < min) return hints.minTime;
  }
  if (hints.maxDay && hints.maxTime && sameDay(day, hints.maxDay)) {
    const max = secondsOfDay(hints.maxTime);
    if (max !== undefined && at > max) return hints.maxTime;
  }
  return time;
}
