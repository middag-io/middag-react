/**
 * TimeField — time-of-day input on the native `<input type="time">`.
 *
 * Value: 'HH:mm' on a 24-hour clock; an empty field is ''. A stored
 * 'HH:mm:ss' value is shown as 'HH:mm' and is not rewritten until the user
 * edits the field.
 */

import type { ReactElement } from "react";

import { useTranslation } from "@/i18n/useTranslation";
import { Input } from "@/primitives/reui/input";

export interface TimeFieldProps {
  id: string;
  value: string | null | undefined;
  onChange: (value: string) => void;
  placeholder?: string;
  disabled?: boolean;
  readOnly?: boolean;
  required?: boolean;
  error?: string;
  helpTextId?: string;
  errorId?: string;
}

/** Reduces a stored 'HH:mm' or 'HH:mm:ss' value to what the input shows. */
function toTimeInputValue(value: unknown): string {
  if (typeof value !== "string") return "";
  return value.slice(0, 5);
}

export function TimeField({
  id,
  value,
  onChange,
  placeholder,
  disabled,
  readOnly,
  required,
  error,
  helpTextId,
  errorId,
}: TimeFieldProps): ReactElement {
  const { t } = useTranslation();
  const describedBy =
    [error ? errorId : undefined, helpTextId].filter(Boolean).join(" ") || undefined;

  return (
    <Input
      id={id}
      type="time"
      value={toTimeInputValue(value)}
      // Browsers may report seconds when the step allows them; the contract
      // value is 'HH:mm'.
      onChange={(e) => onChange(e.target.value.slice(0, 5))}
      placeholder={placeholder ?? t("middag.ui.form.time_placeholder")}
      disabled={disabled}
      readOnly={readOnly}
      aria-invalid={error ? true : undefined}
      aria-required={required || undefined}
      aria-describedby={describedBy}
    />
  );
}
