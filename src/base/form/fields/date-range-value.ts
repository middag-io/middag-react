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
 * A date of a stored or initial value: a `YYYY-MM-DD` string is read as local
 * midnight of that day; a `Date`, or an older value sent as an ISO instant,
 * is kept as the instant it names.
 */
function readDate(input: unknown): Date | undefined {
  if (input instanceof Date) return Number.isNaN(input.getTime()) ? undefined : input;
  if (typeof input !== "string" || input === "") return undefined;
  const match = CALENDAR_DATE.exec(input);
  if (match) {
    const date = new Date(Number(match[1]), Number(match[2]) - 1, Number(match[3]));
    return Number.isNaN(date.getTime()) ? undefined : date;
  }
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
