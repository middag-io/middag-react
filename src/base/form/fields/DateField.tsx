/**
 * DateField — date/datetime input with Calendar popover.
 *
 * Uses ReUI Calendar + Popover + date-fns format/parse.
 * Value: ISO 8601 string (YYYY-MM-DD for date, YYYY-MM-DDTHH:mm[:ss] for datetime).
 *
 * The `min`, `max` and `step` hints of the contract disable the days out of
 * range (and, for `date`, off the step grid) on the Calendar, and reach the
 * native time input as attributes. See date-hints.ts.
 */

import { useCallback, useMemo, useState, type ReactElement } from "react";
import { format, isValid, parse } from "date-fns";

import { useTranslation } from "@/i18n/useTranslation";
import { Button } from "@/primitives/reui/button";
import { Calendar } from "@/primitives/reui/calendar";
import { Input } from "@/primitives/reui/input";
import { Popover, PopoverContent, PopoverTrigger } from "@/primitives/reui/popover";

import {
  clampTime,
  isDayDisabled,
  keepsSeconds,
  resolveDateHints,
  sameDay,
  timeInputStep,
} from "./date-hints";

export interface DateFieldProps {
  id: string;
  value: string;
  onChange: (value: string) => void;
  mode?: "date" | "datetime";
  placeholder?: string;
  disabled?: boolean;
  required?: boolean;
  error?: string;
  helpTextId?: string;
  errorId?: string;
  /** ISO lower bound, in the format of the mode (contract hint). */
  min?: unknown;
  /** ISO upper bound, in the format of the mode (contract hint). */
  max?: unknown;
  /** Step: days for `date`, seconds for `datetime` (contract hint). */
  step?: unknown;
}

const DATE_FORMAT = "yyyy-MM-dd";

function CalendarIcon() {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2} className="icon-md">
      <rect x="3" y="4" width="18" height="18" rx="2" ry="2" />
      <line x1="16" y1="2" x2="16" y2="6" />
      <line x1="8" y1="2" x2="8" y2="6" />
      <line x1="3" y1="10" x2="21" y2="10" />
    </svg>
  );
}

export function DateField({
  id,
  value,
  onChange,
  mode = "date",
  placeholder,
  disabled,
  // `required` is not read: the trigger is a button, which supports neither
  // aria-required nor aria-invalid. The label marks the field as required and
  // the error reaches assistive tech through aria-describedby.
  error,
  helpTextId,
  errorId,
  min,
  max,
  step,
}: DateFieldProps): ReactElement {
  const { t, formatDate } = useTranslation();
  const [open, setOpen] = useState(false);
  const hints = useMemo(() => resolveDateHints({ min, max, step }, mode), [min, max, step, mode]);
  const withSeconds = mode === "datetime" && keepsSeconds(hints);

  const describedBy =
    [error ? errorId : undefined, helpTextId].filter(Boolean).join(" ") || undefined;

  // Parse current value to Date object
  const dateValue = value ? parse(value.split("T")[0], DATE_FORMAT, new Date()) : undefined;
  const selectedDate = dateValue && isValid(dateValue) ? dateValue : undefined;

  // Time portion (for datetime mode)
  const timePart =
    mode === "datetime" && value?.includes("T")
      ? (value.split("T")[1]?.slice(0, withSeconds ? 8 : 5) ?? "")
      : "";

  // The time bounds apply on the day of the bound only.
  const timeMin =
    selectedDate && hints.minDay && hints.minTime && sameDay(selectedDate, hints.minDay)
      ? hints.minTime
      : undefined;
  const timeMax =
    selectedDate && hints.maxDay && hints.maxTime && sameDay(selectedDate, hints.maxDay)
      ? hints.maxTime
      : undefined;

  const handleDateSelect = useCallback(
    (date: Date | undefined) => {
      if (!date) {
        onChange("");
        setOpen(false);
        return;
      }
      const dateStr = format(date, DATE_FORMAT);
      if (mode === "datetime") {
        // A new day with no time yet starts at the lower bound when it is the bound's day.
        // The time kept from the previous day is clamped to the bounds of the new one.
        const start =
          hints.minDay && hints.minTime && sameDay(date, hints.minDay) ? hints.minTime : "00:00";
        onChange(`${dateStr}T${clampTime(timePart || start, date, hints)}`);
      } else {
        onChange(dateStr);
      }
      if (mode === "date") setOpen(false);
    },
    [onChange, mode, timePart, hints],
  );

  const handleTimeChange = useCallback(
    (e: React.ChangeEvent<HTMLInputElement>) => {
      const time = e.target.value;
      const dateStr = value?.split("T")[0] ?? format(new Date(), DATE_FORMAT);
      onChange(`${dateStr}T${time}`);
    },
    [onChange, value],
  );

  const handleClear = useCallback(() => {
    onChange("");
    setOpen(false);
  }, [onChange]);

  // Shown in the person's locale (pt-BR 11/12/2026, en 12/11/2026); the value on the
  // wire stays ISO 8601 (DATE_FORMAT).
  const shownDate = selectedDate
    ? formatDate(selectedDate, { day: "2-digit", month: "2-digit", year: "numeric" })
    : "";
  const displayValue = selectedDate
    ? mode === "datetime" && timePart
      ? `${shownDate} ${timePart}`
      : shownDate
    : "";

  const defaultPlaceholder =
    mode === "datetime"
      ? t("middag.ui.form.datetime_placeholder")
      : t("middag.ui.form.date_placeholder");

  return (
    <Popover open={open} onOpenChange={setOpen}>
      <div className="relative">
        <PopoverTrigger asChild>
          <button
            type="button"
            id={id}
            disabled={disabled}
            aria-describedby={describedBy}
            className="border-input bg-background ring-ring focus:ring-ring rounded-small type-body disabled:opacity-disabled flex h-9 w-full items-center border px-3 py-1 shadow-xs transition-colors focus:ring-1 focus:outline-none disabled:cursor-not-allowed"
          >
            <span
              className={
                displayValue
                  ? "text-foreground flex-1 text-left"
                  : "text-muted-foreground flex-1 text-left"
              }
            >
              {displayValue || placeholder || defaultPlaceholder}
            </span>
            <CalendarIcon />
          </button>
        </PopoverTrigger>

        <PopoverContent align="start" className="w-auto p-0">
          <Calendar
            mode="single"
            selected={selectedDate}
            onSelect={handleDateSelect}
            captionLayout="dropdown"
            defaultMonth={selectedDate}
            disabled={(day: Date) => isDayDisabled(day, hints, mode)}
            startMonth={hints.minDay}
            endMonth={hints.maxDay}
          />

          {mode === "datetime" && (
            <div className="border-border flex items-center gap-2 border-t px-3 py-2">
              <Input
                type="time"
                value={timePart}
                onChange={handleTimeChange}
                step={timeInputStep(hints)}
                min={timeMin}
                max={timeMax}
                placeholder={t("middag.ui.form.time_placeholder")}
                className="h-8 w-auto"
              />
            </div>
          )}

          <div className="border-border flex justify-between border-t px-3 py-2">
            <Button type="button" variant="ghost" defaultSize="sm" onClick={handleClear}>
              {t("middag.ui.form.date_clear")}
            </Button>
          </div>
        </PopoverContent>
      </div>
    </Popover>
  );
}
