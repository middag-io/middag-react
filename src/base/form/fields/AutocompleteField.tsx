/**
 * AutocompleteField — single choice from static options, with type-ahead.
 *
 * Value: one string, the `value` of one of the field's `options`; empty is ''.
 * The options are filtered locally by label, ignoring case. A stored value that
 * is not among the options (older data) is kept and shown as is: the field
 * never clears it on its own.
 *
 * Asynchronous search belongs to `entity_picker`; this field only reads the
 * options it is given.
 */

import { useCallback, useMemo, useState, type ReactElement } from "react";
import { Combobox as ComboboxPrimitive } from "@base-ui/react";
import { XIcon } from "lucide-react";

import { TruncatedText } from "@/base/partials/TruncatedText";
import { useTranslation } from "@/i18n/useTranslation";
import {
  Combobox,
  ComboboxContent,
  ComboboxEmpty,
  ComboboxInput,
  ComboboxItem,
  ComboboxList,
  ComboboxTrigger,
} from "@/primitives/reui/combobox";
import { InputGroupAddon, InputGroupButton } from "@/primitives/reui/input-group";

export interface AutocompleteOption {
  value: string;
  label: string;
  /** False for the one that the record holds and that may not be chosen again. */
  allowed?: boolean;
}

export interface AutocompleteFieldProps {
  id: string;
  value: string | null | undefined;
  onChange: (value: string) => void;
  options?: AutocompleteOption[];
  placeholder?: string;
  disabled?: boolean;
  readOnly?: boolean;
  required?: boolean;
  error?: string;
  helpTextId?: string;
  errorId?: string;
}

const NO_OPTIONS: AutocompleteOption[] = [];

export function AutocompleteField({
  id,
  value,
  onChange,
  options = NO_OPTIONS,
  placeholder,
  disabled,
  readOnly,
  required,
  error,
  helpTextId,
  errorId,
}: AutocompleteFieldProps): ReactElement {
  const { t } = useTranslation();
  const current = typeof value === "string" ? value : "";

  const labelOf = useCallback(
    (itemValue: string | null): string => {
      if (!itemValue) return "";
      return options.find((option) => option.value === itemValue)?.label ?? itemValue;
    },
    [options],
  );

  // The input starts with the selected option's label, or the raw value when
  // it is not one of the options.
  const [query, setQuery] = useState(() => labelOf(current));

  // A value set from outside (a form reset) replaces the input text too.
  const [seenValue, setSeenValue] = useState(current);
  if (seenValue !== current) {
    setSeenValue(current);
    setQuery(labelOf(current));
  }

  const describedBy =
    [error ? errorId : undefined, helpTextId].filter(Boolean).join(" ") || undefined;

  const filteredValues = useMemo(() => {
    const q = query.trim().toLowerCase();
    // The input showing the current selection is not a search.
    if (!q || (current && query === labelOf(current))) {
      return options.map((option) => option.value);
    }
    return options
      .filter((option) => option.label.toLowerCase().includes(q))
      .map((option) => option.value);
  }, [options, query, current, labelOf]);

  const handleValueChange = useCallback(
    (next: string | null) => {
      const nextValue = next ?? "";
      setQuery(labelOf(nextValue));
      onChange(nextValue);
    },
    [labelOf, onChange],
  );

  const editable = !disabled && !readOnly;

  return (
    <Combobox<string>
      items={filteredValues}
      // Filtering happens above, by label; the primitive must not filter again.
      filter={null}
      itemToStringLabel={labelOf}
      value={current || null}
      onValueChange={handleValueChange}
      inputValue={query}
      onInputValueChange={(next) => setQuery(next)}
      disabled={disabled}
      readOnly={readOnly}
    >
      <ComboboxInput
        id={id}
        placeholder={placeholder ?? t("middag.ui.form.entity_search")}
        disabled={disabled}
        readOnly={readOnly}
        aria-invalid={error ? true : undefined}
        aria-required={required || undefined}
        aria-describedby={describedBy}
        // The primitive's own clear and trigger buttons carry no accessible
        // name; named ones are rendered below instead.
        showClear={false}
        showTrigger={false}
      >
        {editable && (
          <InputGroupAddon align="inline-end">
            {current !== "" && (
              <ComboboxPrimitive.Clear
                data-slot="combobox-clear"
                aria-label={t("middag.ui.form.autocomplete_clear")}
                render={<InputGroupButton variant="ghost" size="icon-xs" />}
              >
                <XIcon className="pointer-events-none" />
              </ComboboxPrimitive.Clear>
            )}
            <InputGroupButton size="icon-xs" variant="ghost" asChild>
              <ComboboxTrigger aria-label={t("middag.ui.form.autocomplete_options")} />
            </InputGroupButton>
          </InputGroupAddon>
        )}
      </ComboboxInput>
      <ComboboxContent>
        <ComboboxEmpty className="type-body px-4 py-3">
          {t("middag.ui.form.entity_no_results")}
        </ComboboxEmpty>
        <ComboboxList>
          {filteredValues.map((itemValue) => (
            <ComboboxItem
              key={itemValue}
              value={itemValue}
              disabled={options.find((option) => option.value === itemValue)?.allowed === false}
              className="px-3 py-2"
            >
              <TruncatedText className="type-body">{labelOf(itemValue)}</TruncatedText>
            </ComboboxItem>
          ))}
        </ComboboxList>
      </ComboboxContent>
    </Combobox>
  );
}
