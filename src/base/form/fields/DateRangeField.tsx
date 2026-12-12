/**
 * DateRangeField — date range selector with filter operators and presets.
 *
 * Uses ReUI DateSelector for rich date filtering (is, before, after, between).
 * Lazy-loaded in FormField.tsx — date-fns is in the lazy chunk.
 *
 * The value on the wire carries `startDate` and `endDate` as `YYYY-MM-DD`
 * calendar dates (see date-range-value.ts), never as UTC instants.
 */

import { useCallback, useEffect, useMemo, useRef, type ReactElement } from "react";

import { useTranslation } from "@/i18n/useTranslation";
import {
  DateSelector,
  type DateSelectorFilterType,
  type DateSelectorValue,
} from "@/primitives/reui/date-selector";

import { dateRangeValueKey, fromDateRangeValue, toDateRangePayload } from "./date-range-value";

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

  // The selector calls onChange whenever its computed value changes, mount
  // included. A parent that stores the payload and passes it back as `value`
  // would otherwise get it again on every render: the same selection is not
  // emitted twice, and the same dates keep the same `Date` objects.
  const valueKey = dateRangeValueKey(value);
  const valueKeyRef = useRef(valueKey);
  useEffect(() => {
    valueKeyRef.current = valueKey;
  }, [valueKey]);

  // Consumers pass onChange inline (a new function on every render). The
  // selector re-runs its emit effect when onChange changes, with its own state,
  // which typing in the input does not update: a handler that followed the
  // parent's would send the value from before the typing again and erase it.
  // handleChange stays the same function and calls the latest onChange.
  const onChangeRef = useRef(onChange);
  useEffect(() => {
    onChangeRef.current = onChange;
  }, [onChange]);

  const handleChange = useCallback((val: DateSelectorValue) => {
    const payload = toDateRangePayload(val);
    const key = dateRangeValueKey(payload);
    if (key === valueKeyRef.current) return;
    valueKeyRef.current = key;
    onChangeRef.current(payload);
  }, []);

  // eslint-disable-next-line react-hooks/exhaustive-deps -- rebuilt only when the key changes
  const selectorValue = useMemo(() => fromDateRangeValue(value), [valueKey]);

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
