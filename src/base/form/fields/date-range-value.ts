/**
 * Wire format of the `date_range` field.
 *
 * The selector works with `Date` objects; the wire carries calendar dates.
 * `startDate` and `endDate` go out as `YYYY-MM-DD`, the local calendar day the
 * user picked, never as an instant: `toISOString()` would turn midnight in a
 * zone west of Greenwich into the previous or next UTC day, and the server
 * reads a value without an offset in the host time zone anyway.
 */

import type { DateSelectorValue } from "@/primitives/reui/date-selector";

/** `DateSelectorValue` with the two dates as `YYYY-MM-DD` strings. */
export type DateRangePayload = Omit<DateSelectorValue, "startDate" | "endDate"> & {
  startDate?: string;
  endDate?: string;
};

const CALENDAR_DATE = /^(\d{4})-(\d{2})-(\d{2})$/;

/** The local calendar day of `date` as `YYYY-MM-DD`. */
export function toCalendarDate(date: Date): string {
  const year = String(date.getFullYear()).padStart(4, "0");
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
}

/** The selector value as it goes on the wire. */
export function toDateRangePayload(value: DateSelectorValue): DateRangePayload {
  const { startDate, endDate, ...rest } = value;
  const payload: DateRangePayload = { ...rest };
  if (startDate && !Number.isNaN(startDate.getTime()))
    payload.startDate = toCalendarDate(startDate);
  if (endDate && !Number.isNaN(endDate.getTime())) payload.endDate = toCalendarDate(endDate);
  return payload;
}

/**
 * `YYYY-MM-DD` as local midnight of that day, or `undefined` when the day
 * does not exist ('2026-02-31' would roll over into March). Built with
 * `setFullYear` so years 0-99 stay in the first century instead of 19xx.
 */
export function fromCalendarDate(input: string): Date | undefined {
  const match = CALENDAR_DATE.exec(input);
  if (!match) return undefined;
  const year = Number(match[1]);
  const month = Number(match[2]) - 1;
  const day = Number(match[3]);
  const date = new Date(0);
  date.setFullYear(year, month, day);
  date.setHours(0, 0, 0, 0);
  if (date.getFullYear() !== year || date.getMonth() !== month || date.getDate() !== day) {
    return undefined;
  }
  return date;
}

/**
 * A date of a stored or initial value: a `YYYY-MM-DD` string is read as local
 * midnight of that day; a `Date`, or an older value sent as an ISO instant,
 * is kept as the instant it names.
 */
function readDate(input: unknown): Date | undefined {
  if (input instanceof Date) return Number.isNaN(input.getTime()) ? undefined : input;
  if (typeof input !== "string" || input === "") return undefined;
  if (CALENDAR_DATE.test(input)) return fromCalendarDate(input);
  const date = new Date(input);
  return Number.isNaN(date.getTime()) ? undefined : date;
}

/** A form value (wire payload, or selector value) as the selector reads it. */
export function fromDateRangeValue(value: unknown): DateSelectorValue | undefined {
  if (!value || typeof value !== "object") return undefined;
  const { startDate, endDate, ...rest } = value as Record<string, unknown>;
  const result = { ...rest } as unknown as DateSelectorValue;
  const start = readDate(startDate);
  const end = readDate(endDate);
  if (start) result.startDate = start;
  if (end) result.endDate = end;
  return result;
}

const SCALAR_KEYS = ["period", "operator", "year", "month", "quarter", "halfYear"] as const;

/** A date of a value as a key: `Date` as its instant, a string as it is. */
function dateKey(input: unknown): string | null {
  if (input instanceof Date) return Number.isNaN(input.getTime()) ? null : input.toISOString();
  return typeof input === "string" && input !== "" ? input : null;
}

/** A range end (`{ year, value }`) as a key. */
function rangeKey(input: unknown): [unknown, unknown] | null {
  if (!input || typeof input !== "object") return null;
  const { year, value } = input as { year?: unknown; value?: unknown };
  return [year ?? null, value ?? null];
}

/**
 * A stable string for what the selector reads from a value: the two dates as
 * sent (`YYYY-MM-DD`, an older ISO instant, or a `Date` as its instant), the
 * scalar keys, and the range ends by year and value. Two values with the same
 * key select the same thing, so the field neither re-emits nor rebuilds its
 * `Date` objects for them.
 */
export function dateRangeValueKey(value: unknown): string {
  if (!value || typeof value !== "object") return "";
  const v = value as Record<string, unknown>;
  return JSON.stringify([
    ...SCALAR_KEYS.map((key) => v[key] ?? null),
    dateKey(v.startDate),
    dateKey(v.endDate),
    rangeKey(v.rangeStart),
    rangeKey(v.rangeEnd),
  ]);
}
