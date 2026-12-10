/**
 * SliderField -- numeric range input (single value or two-thumb range).
 *
 * Wraps the ReUI Slider (Radix) primitive with form-field aria plumbing.
 * Radix works in arrays internally; this field accepts/returns a scalar for
 * single mode and a [from, to] tuple when `multiple` is set.
 */

import type { ReactElement } from "react";

import { useTranslation } from "@/i18n/useTranslation";
import { Slider } from "@/primitives/reui/slider";

export interface SliderFieldProps {
  id: string;
  value: number | number[] | null;
  onChange: (value: number | number[]) => void;
  min?: number;
  max?: number;
  step?: number;
  multiple?: boolean;
  disabled?: boolean;
  required?: boolean;
  error?: string;
  helpTextId?: string;
  errorId?: string;
  /** Id of the visible label (FormField renders it); names the group and the thumbs. */
  labelId?: string;
}

export function SliderField({
  id,
  value,
  onChange,
  min = 0,
  max = 100,
  step = 1,
  multiple = false,
  disabled,
  error,
  helpTextId,
  errorId,
  labelId,
}: SliderFieldProps): ReactElement {
  const describedBy =
    [error ? errorId : undefined, helpTextId].filter(Boolean).join(" ") || undefined;

  const arrayValue = Array.isArray(value)
    ? value
    : value == null
      ? multiple
        ? [min, max]
        : [min]
      : [value];

  const { t } = useTranslation();
  const boundIds = [`${id}-min`, `${id}-max`];

  const display = multiple ? arrayValue.join(" – ") : String(arrayValue[0] ?? min);

  return (
    // The thumbs (role="slider") carry the name, description and invalid
    // state. Required is not an ARIA state of a slider: the label says it.
    <div role="group" aria-labelledby={labelId} className="flex items-center gap-4">
      {multiple && (
        <>
          <span id={boundIds[0]} hidden>
            {t("middag.ui.form.slider_min")}
          </span>
          <span id={boundIds[1]} hidden>
            {t("middag.ui.form.slider_max")}
          </span>
        </>
      )}
      <Slider
        id={id}
        value={arrayValue}
        min={min}
        max={max}
        step={step}
        disabled={disabled}
        onValueChange={(vals: number[]) => onChange(multiple ? vals : (vals[0] ?? min))}
        getThumbProps={(index) => ({
          "aria-labelledby":
            [labelId, multiple ? boundIds[index] : undefined].filter(Boolean).join(" ") ||
            undefined,
          "aria-describedby": describedBy,
          "aria-invalid": error ? true : undefined,
        })}
      />
      <span
        aria-hidden="true"
        className="text-muted-foreground type-body min-w-12 text-right tabular-nums"
      >
        {display}
      </span>
    </div>
  );
}
