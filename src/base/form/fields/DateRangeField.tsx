/**
 * DateRangeField — date range selector with filter operators and presets.
 *
 * Uses ReUI DateSelector for rich date filtering (is, before, after, between).
 * Lazy-loaded in FormField.tsx — date-fns is in the lazy chunk.
 *
 * The value on the wire carries `startDate` and `endDate` as `YYYY-MM-DD`
 * calendar dates (see date-range-value.ts), never as UTC instants.
 */

import { useCallback, useMemo, type ReactElement } from "react";

import { useTranslation } from "@/i18n/useTranslation";
import {
  DateSelector,
  type DateSelectorFilterType,
  type DateSelectorValue,
} from "@/primitives/reui/date-selector";

import { fromDateRangeValue, toDateRangePayload } from "./date-range-value";

export interface DateRangeFieldProps {
  id: string;
  value: unknown;
  onChange: (value: unknown) => void;
  operator?: string;
  placeholder?: string;
  disabled?: boolean;
  required?: boolean;
  error?: string;
  helpTextId?: string;
  errorId?: string;
  /** Id of the visible label (FormField renders it); names the group for assistive tech. */
  labelId?: string;
}

export function DateRangeField({
  id,
  value,
  onChange,
  operator,
  required,
  error,
  helpTextId,
  errorId,
  labelId,
}: DateRangeFieldProps): ReactElement {
  const describedBy =
    [error ? errorId : undefined, helpTextId].filter(Boolean).join(" ") || undefined;

  const { t } = useTranslation();
  const i18n = useMemo(
    () => ({
      clear: t("middag.ui.form.date_range_clear"),
      today: t("middag.ui.form.date_range_today"),
      previousMonth: t("middag.ui.form.date_range_previous_month"),
      nextMonth: t("middag.ui.form.date_range_next_month"),
    }),
    [t],
  );

  const handleChange = useCallback(
    (val: DateSelectorValue) => {
      onChange(toDateRangePayload(val));
    },
    [onChange],
  );

  const selectorValue = useMemo(() => fromDateRangeValue(value), [value]);

  return (
    // The group carries the name. The text input (a textbox, which supports
    // them) carries the name, description, required and invalid states.
    <div role="group" aria-labelledby={labelId}>
      <DateSelector
        value={selectorValue}
        onChange={handleChange}
        allowRange
        defaultFilterType={(operator as DateSelectorFilterType) ?? "is"}
        presetMode={operator ? (operator as DateSelectorFilterType) : undefined}
        showInput
        i18n={i18n}
        inputProps={{
          id,
          "aria-labelledby": labelId,
          "aria-describedby": describedBy,
          "aria-required": required || undefined,
          "aria-invalid": error ? true : undefined,
        }}
      />
    </div>
  );
}
