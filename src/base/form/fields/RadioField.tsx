/**
 * RadioField -- radio group for single selection from options.
 *
 * Wraps the ReUI RadioGroup (Radix) primitive with form-field aria plumbing.
 */

import type { ReactElement } from "react";

import { Label } from "@/primitives/reui/label";
import { RadioGroup, RadioGroupItem } from "@/primitives/reui/radio-group";

export interface RadioOption {
  value: string;
  label: string;
  /** False for the one that the record holds and that may not be chosen again. */
  allowed?: boolean;
}

export interface RadioFieldProps {
  id: string;
  value: string;
  onChange: (value: string) => void;
  options: RadioOption[];
  disabled?: boolean;
  required?: boolean;
  error?: string;
  helpTextId?: string;
  errorId?: string;
  /** Id of the visible label (FormField renders it); names the group for assistive tech. */
  labelId?: string;
}

export function RadioField({
  id,
  value,
  onChange,
  options,
  disabled,
  required,
  error,
  helpTextId,
  errorId,
  labelId,
}: RadioFieldProps): ReactElement {
  const describedBy =
    [error ? errorId : undefined, helpTextId].filter(Boolean).join(" ") || undefined;

  return (
    <RadioGroup
      id={id}
      value={value ?? ""}
      onValueChange={onChange}
      disabled={disabled}
      aria-invalid={error ? true : undefined}
      aria-required={required || undefined}
      aria-labelledby={labelId}
      aria-describedby={describedBy}
    >
      {options.map((opt) => {
        const itemId = `${id}-${opt.value}`;
        return (
          <div key={opt.value} className="flex items-center gap-2">
            <RadioGroupItem
              value={opt.value}
              id={itemId}
              disabled={disabled || opt.allowed === false}
            />
            <Label htmlFor={itemId} className="type-body font-normal">
              {opt.label}
            </Label>
          </div>
        );
      })}
    </RadioGroup>
  );
}
