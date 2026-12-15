/**
 * Column value formatting: `format` + `formatOptions` of a dense_table column
 * through Intl and the locale. The accepted keys are `currency`, `decimals`,
 * `dateStyle` and `timeStyle`; an unknown format, key or value, or a value the
 * format cannot read, gives null so the cell falls back to plain text.
 */

import { describe, expect, it } from "vitest";

import { formatColumnValue, isColumnFormat } from "@/base/utils/column-format";

const intlNumber = (locale: string, value: number, options?: Intl.NumberFormatOptions) =>
  new Intl.NumberFormat(locale, options).format(value);

describe("formatColumnValue", () => {
  it("formats a currency with its code and the locale", () => {
    expect(formatColumnValue(1234.5, "currency", { currency: "BRL" }, "pt-BR")).toBe(
      intlNumber("pt-BR", 1234.5, { style: "currency", currency: "BRL" }),
    );
  });

  it("honours decimals on a number and on a currency", () => {
    expect(formatColumnValue("3.14159", "number", { decimals: 2 }, "en")).toBe("3.14");
    expect(formatColumnValue(10, "currency", { currency: "USD", decimals: 0 }, "en")).toBe("$10");
  });

  it("honours dateStyle and timeStyle", () => {
    const date = "2026-12-11T13:00:00Z";
    expect(formatColumnValue(date, "date", { dateStyle: "long" }, "en")).toBe(
      new Intl.DateTimeFormat("en", { dateStyle: "long" }).format(new Date(date)),
    );
    expect(
      formatColumnValue(date, "datetime", { dateStyle: "short", timeStyle: "short" }, "en"),
    ).toBe(
      new Intl.DateTimeFormat("en", { dateStyle: "short", timeStyle: "short" }).format(
        new Date(date),
      ),
    );
    expect(formatColumnValue(date, "time", {}, "en")).toBe(
      new Intl.DateTimeFormat("en", { timeStyle: "short" }).format(new Date(date)),
    );
  });

  it("accepts PHP's empty map as no options", () => {
    expect(formatColumnValue(5, "number", [], "en")).toBe("5");
  });

  it("falls back to plain text for an unknown format, key or value", () => {
    expect(formatColumnValue(5, "percent", {}, "en")).toBeNull();
    expect(formatColumnValue(5, "number", { precision: 2 }, "en")).toBeNull();
    expect(formatColumnValue(5, "number", { decimals: 2.5 }, "en")).toBeNull();
    expect(formatColumnValue(5, "currency", { currency: "real" }, "en")).toBeNull();
    expect(formatColumnValue("2026-12-11", "date", { dateStyle: "tiny" }, "en")).toBeNull();
  });

  it("falls back to plain text for a value the format cannot read", () => {
    expect(formatColumnValue("abc", "number", {}, "en")).toBeNull();
    expect(formatColumnValue(5, "currency", {}, "en")).toBeNull();
    expect(formatColumnValue("not a date", "date", {}, "en")).toBeNull();
    expect(formatColumnValue(null, "number", {}, "en")).toBeNull();
  });

  it("knows only the five formats", () => {
    expect(["number", "currency", "date", "datetime", "time"].every(isColumnFormat)).toBe(true);
    expect(isColumnFormat("badge")).toBe(false);
    expect(isColumnFormat("text")).toBe(false);
  });
});
