/**
 * DurationField — a number and a unit, stored as whole seconds.
 *
 * Value: whole seconds as an integer >= 0, or null when empty. A numeric
 * string ("7200") is read as a number.
 *
 * The unit list comes from the field's `units` (unit sizes in seconds) and the
 * unit for an empty value from `defaultUnit`, when the host sends them. Unknown
 * sizes are ignored; without a usable list the field offers seconds to weeks.
 * Changing the unit keeps the number and recomputes the seconds, as the Moodle
 * duration element does.
 */

import { useState, type ChangeEvent, type ReactElement } from "react";

import { useTranslation } from "@/i18n/useTranslation";
import { Input } from "@/primitives/reui/input";
import { NativeSelect, NativeSelectOption } from "@/primitives/reui/native-select";

import {
  durationSeconds,
  emptyDurationUnit,
  normalizeDurationUnits,
  splitDuration,
} from "./duration-units";

const UNIT_LABEL_KEYS: Record<number, string> = {
  1: "middag.ui.form.duration_unit_seconds",
  60: "middag.ui.form.duration_unit_minutes",
  3600: "middag.ui.form.duration_unit_hours",
  86400: "middag.ui.form.duration_unit_days",
  604800: "middag.ui.form.duration_unit_weeks",
};

function toSeconds(amount: string, unit: number): number | null {
  if (amount.trim() === "") return null;
  const n = Number(amount);
  return Number.isFinite(n) ? Math.round(n * unit) : null;
}

export interface DurationFieldProps {
  id: string;
  labelId?: string;
  value: unknown;
  onChange: (value: number | null) => void;
  units?: number[];
  defaultUnit?: number;
  placeholder?: string;
  disabled?: boolean;
  readOnly?: boolean;
  required?: boolean;
  error?: string;
  helpTextId?: string;
  errorId?: string;
}

export function DurationField({
  id,
  labelId,
  value,
  onChange,
  units: rawUnits,
  defaultUnit,
  placeholder,
  disabled,
  readOnly,
  required,
  error,
  helpTextId,
  errorId,
}: DurationFieldProps): ReactElement {
  const { t } = useTranslation();
  const units = normalizeDurationUnits(rawUnits);
  const seconds = durationSeconds(value);

  const [state, setState] = useState(() => ({
    ...splitDuration(value, units, defaultUnit),
    seconds,
  }));

  // A value that does not match what the inputs show came from outside (a
  // reset or a server value): show it afresh. Values the field emitted itself
  // keep the number and unit the user typed.
  let { amount, unit } = state;
  if (seconds !== state.seconds) {
    ({ amount, unit } = splitDuration(value, units, defaultUnit));
    setState({ amount, unit, seconds });
  } else if (!units.includes(unit)) {
    unit = emptyDurationUnit(units, defaultUnit);
  }

  const describedBy =
    [error ? errorId : undefined, helpTextId].filter(Boolean).join(" ") || undefined;

  function emit(nextAmount: string, nextUnit: number): void {
    const next = toSeconds(nextAmount, nextUnit);
    // Only whole seconds are stored: when the number typed is finer than that,
    // show the number the stored value stands for instead of the typed one.
    const shown =
      next !== null && Math.abs(Number(nextAmount) * nextUnit - next) > 1e-9
        ? String(Number((next / nextUnit).toFixed(4)))
        : nextAmount;
    setState({ amount: shown, unit: nextUnit, seconds: next });
    // A unit change on an empty field changes nothing worth reporting.
    if (next !== seconds || typeof value === "string") onChange(next);
  }

  return (
    <div role="group" aria-labelledby={labelId} className="flex items-center gap-2">
      <Input
        id={id}
        type="number"
        min={0}
        step={unit === 1 ? 1 : "any"}
        inputMode="decimal"
        className="min-w-0 flex-1"
        value={amount}
        onChange={(event: ChangeEvent<HTMLInputElement>) => emit(event.target.value, unit)}
        placeholder={placeholder}
        disabled={disabled}
        readOnly={readOnly}
        aria-invalid={error ? true : undefined}
        aria-required={required || undefined}
        aria-describedby={describedBy}
      />
      <NativeSelect
        aria-label={t("middag.ui.form.duration_unit")}
        value={String(unit)}
        onChange={(event: ChangeEvent<HTMLSelectElement>) =>
          emit(amount, Number(event.target.value))
        }
        disabled={disabled || readOnly}
      >
        {units.map((size) => (
          <NativeSelectOption key={size} value={String(size)}>
            {t(UNIT_LABEL_KEYS[size])}
          </NativeSelectOption>
        ))}
      </NativeSelect>
    </div>
  );
}
