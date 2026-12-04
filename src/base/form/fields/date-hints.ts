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

/** The HTML step base of a date input without `min`: 1970-01-01. */
const EPOCH_DAY = Date.UTC(1970, 0, 1);
const DAY_MS = 86_400_000;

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
  return day ? { day, time: match[4] } : undefined;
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

/** Whole days from the step base to `day`, counted on the calendar (no DST drift). */
function dayNumber(day: Date): number {
  return Math.round(Date.UTC(day.getFullYear(), day.getMonth(), day.getDate()) / DAY_MS);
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
    const base = hints.minDay ? dayNumber(hints.minDay) : Math.round(EPOCH_DAY / DAY_MS);
    return (((n - base) % hints.step) + hints.step) % hints.step !== 0;
  }
  return false;
}

/** Whether the time input keeps seconds: a step that is not a whole minute, or a bound with seconds. */
export function keepsSeconds(hints: ResolvedDateHints): boolean {
  if (hints.step !== undefined && hints.step % 60 !== 0) return true;
  return [hints.minTime, hints.maxTime].some((time) => time !== undefined && time.length === 8);
}
