/**
 * A day with no hour (`YYYY-MM-DD`) is the same day in every zone. It is built
 * from its local components, never with `new Date("YYYY-MM-DD")`, which reads
 * the string as UTC and gives the previous day west of Greenwich.
 */

const DAY = /^(\d{4})-(\d{2})-(\d{2})$/;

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

/**
 * The Date of a value to show: a day with no hour as that day, and anything
 * else as `Date` reads it. A value that is no date gives an invalid Date.
 */
export function readDate(value: string | number): Date {
  const day = typeof value === "string" ? DAY.exec(value.trim()) : null;
  if (!day) return new Date(value);
  return localDay(Number(day[1]), Number(day[2]), Number(day[3])) ?? new Date(NaN);
}
