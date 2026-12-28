/**
 * Column value formatting — `format` and `formatOptions` of a dense_table
 * column, rendered with the current locale through `Intl`.
 *
 * Formats: `number`, `currency`, `date`, `datetime`, `time`. Accepted
 * `formatOptions` keys:
 *
 * - `currency`: an ISO 4217 code (`BRL`, `USD`), required by `currency`;
 * - `decimals`: an integer from 0 to 20, fixed fraction digits for `number`
 *   and `currency`;
 * - `dateStyle`: `short | medium | long | full`, for `date` and `datetime`;
 * - `timeStyle`: `short | medium | long | full`, for `datetime` and `time`.
 *
 * Anything else falls back to the raw value as plain text: an unknown format,
 * an unknown key, an invalid option value, or a value the format cannot read.
 * A day with no hour (`YYYY-MM-DD`) is that day in every zone.
 * A column's `variant` and `timestampFormat` take precedence over `format`.
 */

import { readDate } from "@/base/utils/local-day";

/** The formats this renderer applies. */
export const COLUMN_FORMATS = ["number", "currency", "date", "datetime", "time"] as const;

export type ColumnFormat = (typeof COLUMN_FORMATS)[number];

const OPTION_KEYS = ["currency", "decimals", "dateStyle", "timeStyle"] as const;

const STYLES = ["short", "medium", "long", "full"] as const;

type Style = (typeof STYLES)[number];

interface ColumnFormatOptions {
  currency?: string;
  decimals?: number;
  dateStyle?: Style;
  timeStyle?: Style;
}

/** Whether `format` is a format this renderer applies. */
export function isColumnFormat(format: unknown): format is ColumnFormat {
  return typeof format === "string" && (COLUMN_FORMATS as readonly string[]).includes(format);
}

/**
 * Read `formatOptions`: null when a key is unknown or a value is invalid, so
 * the caller falls back to plain text. PHP sends an empty map as `[]`.
 */
function readOptions(raw: unknown): ColumnFormatOptions | null {
  if (raw === undefined || raw === null) return {};
  if (Array.isArray(raw)) return raw.length === 0 ? {} : null;
  if (typeof raw !== "object") return null;

  const options: ColumnFormatOptions = {};

  for (const [key, value] of Object.entries(raw as Record<string, unknown>)) {
    switch (key) {
      case "currency":
        if (typeof value !== "string" || !/^[A-Z]{3}$/.test(value)) return null;
        options.currency = value;
        break;
      case "decimals":
        if (typeof value !== "number" || !Number.isInteger(value) || value < 0 || value > 20) {
          return null;
        }
        options.decimals = value;
        break;
      case "dateStyle":
      case "timeStyle":
        if (typeof value !== "string" || !(STYLES as readonly string[]).includes(value))
          return null;
        options[key] = value as Style;
        break;
      default:
        if (!(OPTION_KEYS as readonly string[]).includes(key)) return null;
    }
  }

  return options;
}

function toNumber(value: unknown): number | null {
  if (typeof value === "number") return Number.isFinite(value) ? value : null;
  if (typeof value === "string" && value.trim() !== "") {
    const parsed = Number(value);
    return Number.isFinite(parsed) ? parsed : null;
  }
  return null;
}

function toDate(value: unknown): Date | null {
  if (typeof value !== "string" && typeof value !== "number") return null;
  if (typeof value === "string" && value.trim() === "") return null;
  const date = readDate(value);
  return Number.isNaN(date.getTime()) ? null : date;
}

function fractionDigits(decimals: number | undefined): Intl.NumberFormatOptions {
  return decimals === undefined
    ? {}
    : { minimumFractionDigits: decimals, maximumFractionDigits: decimals };
}

/**
 * The formatted value, or null when the column falls back to plain text.
 */
export function formatColumnValue(
  value: unknown,
  format: unknown,
  formatOptions: unknown,
  locale: string,
): string | null {
  if (!isColumnFormat(format)) return null;

  const options = readOptions(formatOptions);
  if (options === null) return null;

  try {
    switch (format) {
      case "number": {
        const number = toNumber(value);
        return number === null
          ? null
          : new Intl.NumberFormat(locale, fractionDigits(options.decimals)).format(number);
      }
      case "currency": {
        const number = toNumber(value);
        if (number === null || options.currency === undefined) return null;
        return new Intl.NumberFormat(locale, {
          style: "currency",
          currency: options.currency,
          ...fractionDigits(options.decimals),
        }).format(number);
      }
      case "date": {
        const date = toDate(value);
        return date === null
          ? null
          : new Intl.DateTimeFormat(locale, { dateStyle: options.dateStyle ?? "medium" }).format(
              date,
            );
      }
      case "datetime": {
        const date = toDate(value);
        return date === null
          ? null
          : new Intl.DateTimeFormat(locale, {
              dateStyle: options.dateStyle ?? "medium",
              timeStyle: options.timeStyle ?? "short",
            }).format(date);
      }
      case "time": {
        const date = toDate(value);
        return date === null
          ? null
          : new Intl.DateTimeFormat(locale, { timeStyle: options.timeStyle ?? "short" }).format(
              date,
            );
      }
    }
  } catch {
    // An option Intl refuses (an unsupported currency code): plain text.
    return null;
  }

  return null;
}
