/**
 * EntityPickerField — searchable entity selection with avatar support.
 *
 * Two modes:
 *   - Static: options provided directly, filtered locally
 *   - Async: fetches from autocompleteHref on input (debounced 300ms)
 *
 * Each item can display: avatar image, primary label, subtitle line.
 */

import { useCallback, useEffect, useMemo, useRef, useState, type ReactElement } from "react";
import { Combobox as ComboboxPrimitive } from "@base-ui/react";
import { XIcon } from "lucide-react";

import { TruncatedText } from "@/base/partials/TruncatedText";
import { useTranslation } from "@/i18n/useTranslation";
import { beginPending, trackedFetch } from "@/lib/host-pending";
import { Avatar, AvatarFallback, AvatarImage } from "@/primitives/reui/avatar";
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

export interface EntityOption {
  value: string;
  label: string;
  subtitle?: string;
  avatarUrl?: string;
  /** False for the one that the record holds and that may not be chosen again. */
  allowed?: boolean;
}

export interface EntityPickerFieldProps {
  id: string;
  value: string;
  onChange: (value: string) => void;
  options?: EntityOption[];
  /** Pre-selected option so the current value renders before async search loads (edit mode). */
  initialOption?: EntityOption;
  autocompleteHref?: string;
  autocompleteMinChars?: number;
  entityAvatarField?: string;
  entitySubtitleField?: string;
  placeholder?: string;
  disabled?: boolean;
  required?: boolean;
  error?: string;
  helpTextId?: string;
  errorId?: string;
}

function getInitials(name: string): string {
  return name
    .split(/\s+/)
    .slice(0, 2)
    .map((w) => w[0]?.toUpperCase() ?? "")
    .join("");
}

export function EntityPickerField({
  id,
  value,
  onChange,
  options: staticOptions,
  initialOption,
  autocompleteHref,
  autocompleteMinChars = 2,
  entityAvatarField,
  entitySubtitleField,
  placeholder,
  disabled,
  required,
  error,
  helpTextId,
  errorId,
}: EntityPickerFieldProps): ReactElement {
  const { t } = useTranslation();
  // Seed the visible input from the preselected option so edit-mode renders the
  // current selection's label (the ComboboxInput shows the search text, which is
  // empty on load — without this the field looks unselected despite holding a value).
  const [searchQuery, setSearchQuery] = useState(
    () =>
      (value && [initialOption, ...(staticOptions ?? [])].find((o) => o?.value === value)?.label) ||
      "",
  );
  const [asyncOptions, setAsyncOptions] = useState<EntityOption[]>([]);
  const [isLoading, setIsLoading] = useState(false);
  const debounceRef = useRef<ReturnType<typeof setTimeout>>(undefined);

  const isAsync = !!autocompleteHref;

  const describedBy =
    [error ? errorId : undefined, helpTextId].filter(Boolean).join(" ") || undefined;

  // Stable empty array to avoid re-renders
  const emptyOptions = useMemo<EntityOption[]>(() => [], []);
  const safeStaticOptions = useMemo(
    () => staticOptions ?? emptyOptions,
    [staticOptions, emptyOptions],
  );

  // Async fetch with debounce — setState only inside the timeout callback (async),
  // never synchronously in the effect body.
  useEffect(() => {
    if (!isAsync) return;

    if (debounceRef.current) clearTimeout(debounceRef.current);

    if (searchQuery.length < autocompleteMinChars) {
      // Clear via a microtask to avoid synchronous setState in the effect body
      debounceRef.current = setTimeout(() => setAsyncOptions([]), 0);
      return () => {
        if (debounceRef.current) clearTimeout(debounceRef.current);
      };
    }

    // Pending from the moment the search is scheduled, not from when the request
    // leaves: a host waiting on pending work (Moodle's Behat) would otherwise see
    // an idle page during the debounce and read the still-empty list.
    const release = beginPending();

    debounceRef.current = setTimeout(async () => {
      setIsLoading(true);
      try {
        const url = new URL(autocompleteHref!, window.location.origin);
        url.searchParams.set("q", searchQuery);
        const res = await trackedFetch(url.toString());
        if (res.ok) {
          const json = await res.json();
          const items: EntityOption[] = (json.items ?? json.data ?? json).map(
            // eslint-disable-next-line @typescript-eslint/no-explicit-any -- server response
            (item: any) => ({
              value: String(item.value ?? item.id),
              label: String(item.label ?? item.name ?? item.title ?? ""),
              subtitle: entitySubtitleField ? String(item[entitySubtitleField] ?? "") : undefined,
              avatarUrl: entityAvatarField ? String(item[entityAvatarField] ?? "") : undefined,
            }),
          );
          setAsyncOptions(items);
        }
      } catch {
        // Silent — field remains usable
      } finally {
        setIsLoading(false);
        release();
      }
    }, 300);

    return () => {
      if (debounceRef.current) clearTimeout(debounceRef.current);
      release();
    };
  }, [
    searchQuery,
    isAsync,
    autocompleteHref,
    autocompleteMinChars,
    entitySubtitleField,
    entityAvatarField,
  ]);

  const baseOptions = isAsync ? asyncOptions : safeStaticOptions;
  // Keep the currently-selected value renderable. In async mode the option list
  // is empty until the user searches, so an edit-mode preset value (an id with no
  // loaded label) renders blank. Splice the server-provided initialOption in until
  // live results include it.
  const options = useMemo<EntityOption[]>(() => {
    if (!value || baseOptions.some((o) => o.value === value)) return baseOptions;
    const held = [initialOption, ...safeStaticOptions].find((o) => o?.value === value);
    return held ? [held, ...baseOptions] : baseOptions;
  }, [baseOptions, initialOption, safeStaticOptions, value]);

  // Filter static options locally
  const filteredOptions = useMemo(() => {
    if (isAsync) return options;
    // The input showing the current selection is not a search.
    const shown = options.find((o) => o.value === value)?.label;
    if (!searchQuery || searchQuery === shown) return options;
    const q = searchQuery.toLowerCase();
    return options.filter(
      (o) => o.label.toLowerCase().includes(q) || o.subtitle?.toLowerCase().includes(q),
    );
  }, [options, searchQuery, isAsync, value]);

  const handleValueChange = useCallback(
    (val: string | null) => {
      onChange(val ?? "");
    },
    [onChange],
  );

  const emptyMessage = isLoading
    ? t("middag.ui.form.entity_loading")
    : searchQuery.length < autocompleteMinChars && isAsync
      ? t("middag.ui.form.entity_min_chars").replace("{min}", String(autocompleteMinChars))
      : t("middag.ui.form.entity_no_results");

  const showAvatars = !!entityAvatarField || options.some((o) => o.avatarUrl);

  return (
    <Combobox items={filteredOptions} value={value || null} onValueChange={handleValueChange}>
      <ComboboxInput
        id={id}
        placeholder={placeholder ?? t("middag.ui.form.entity_search")}
        disabled={disabled}
        aria-invalid={error ? true : undefined}
        aria-required={required || undefined}
        aria-describedby={describedBy}
        // The primitive's own clear and trigger buttons carry no accessible
        // name (middag-react#206); named ones are rendered below, as in
        // AutocompleteField.
        showClear={false}
        showTrigger={false}
        value={searchQuery}
        onChange={(e) => setSearchQuery(e.target.value)}
      >
        <InputGroupAddon align="inline-end">
          {!!value && (
            <ComboboxPrimitive.Clear
              data-slot="combobox-clear"
              aria-label={t("middag.ui.form.autocomplete_clear")}
              disabled={disabled}
              render={<InputGroupButton variant="ghost" size="icon-xs" />}
            >
              <XIcon className="pointer-events-none" />
            </ComboboxPrimitive.Clear>
          )}
          <InputGroupButton
            size="icon-xs"
            variant="ghost"
            asChild
            className="group-has-data-[slot=combobox-clear]/input-group:hidden data-pressed:bg-transparent"
            disabled={disabled}
          >
            <ComboboxTrigger aria-label={t("middag.ui.form.autocomplete_options")} />
          </InputGroupButton>
        </InputGroupAddon>
      </ComboboxInput>
      <ComboboxContent>
        <ComboboxEmpty className="type-body px-4 py-3">{emptyMessage}</ComboboxEmpty>
        <ComboboxList>
          {filteredOptions.map((option) => (
            <ComboboxItem
              key={option.value}
              value={option.value}
              disabled={option.allowed === false}
              className="flex items-center gap-3 px-3 py-2"
            >
              {showAvatars && (
                <Avatar className="h-7 w-7 shrink-0">
                  {option.avatarUrl && <AvatarImage src={option.avatarUrl} alt={option.label} />}
                  <AvatarFallback className="type-body-sm">
                    {getInitials(option.label)}
                  </AvatarFallback>
                </Avatar>
              )}
              <div className="min-w-0 flex-1">
                <TruncatedText as="div" className="type-body">
                  {option.label}
                </TruncatedText>
                {option.subtitle && (
                  <TruncatedText as="div" className="text-muted-foreground type-body-sm">
                    {option.subtitle}
                  </TruncatedText>
                )}
              </div>
            </ComboboxItem>
          ))}
        </ComboboxList>
      </ComboboxContent>
    </Combobox>
  );
}
