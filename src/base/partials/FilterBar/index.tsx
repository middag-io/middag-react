/**
 * FilterBar — filter trigger button + popover/sheet with available filters.
 *
 * Desktop (>=1024px): Popover. Tablet/Mobile: Sheet from bottom.
 */

import { Fragment, useId, useState, type ReactElement } from "react";
import { FilterIcon } from "@hugeicons/core-free-icons";
import { HugeiconsIcon } from "@hugeicons/react";

import { useFocusAfterRemoval } from "@/base/hooks/useFocusAfterRemoval";
import { TruncatedText } from "@/base/partials/TruncatedText";
import { useTranslation } from "@/i18n/useTranslation";
import { Badge } from "@/primitives/reui/badge";
import { Button } from "@/primitives/reui/button";
import { Checkbox } from "@/primitives/reui/checkbox";
import { Popover, PopoverContent, PopoverTrigger } from "@/primitives/reui/popover";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/primitives/reui/select";
import { Separator } from "@/primitives/reui/separator";

const RENDERABLE_FILTER_TYPES: ReadonlySet<string> = new Set([
  "select",
  "multiselect",
  "date_range",
]);

/** FilterType is an open enum: a type this renderer cannot draw is skipped, not shown as a bare label. */
function isRenderableFilter(filter: { type: string }): boolean {
  return RENDERABLE_FILTER_TYPES.has(filter.type);
}

export interface FilterDef {
  key: string;
  label: string;
  type: "select" | "multiselect" | "date_range";
  options?: Array<{ value: string; label: string }>;
}

export interface AppliedFilters {
  [key: string]: string | string[];
}

export interface FilterBarProps {
  filters: FilterDef[];
  applied: AppliedFilters;
  onApply: (key: string, value: string | string[]) => void;
  onRemove: (key: string) => void;
  onClearAll: () => void;
  /** When true, chips are rendered externally (e.g. inline in DataTable toolbar). */
  hideChips?: boolean;
}

export function FilterBar({
  filters,
  applied,
  onApply,
  onRemove,
  onClearAll,
  hideChips = false,
}: FilterBarProps): ReactElement {
  const { t } = useTranslation();
  const [open, setOpen] = useState(false);
  // Ties each field's visible label to its select trigger: without it the
  // trigger was announced by its value alone ("combobox: Open").
  const fieldIdPrefix = useId();
  const appliedCount = Object.keys(applied).length;
  const boxRef = useFocusAfterRemoval<HTMLDivElement>();

  return (
    <div ref={boxRef} className={hideChips ? "" : "flex flex-col gap-2"}>
      <Popover open={open} onOpenChange={setOpen}>
        <PopoverTrigger asChild>
          {hideChips ? (
            <button
              className="text-muted-foreground hover:text-foreground hover:border-muted-foreground border-border rounded-small type-body-sm inline-flex h-[30px] cursor-pointer items-center gap-1 border border-dashed px-3 font-medium transition-colors hover:border-solid"
              type="button"
            >
              <svg
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth={2.5}
                className="icon-xs"
              >
                <line x1="12" y1="5" x2="12" y2="19" />
                <line x1="5" y1="12" x2="19" y2="12" />
              </svg>
              {t("middag.ui.filter.add")}
            </button>
          ) : (
            <Button variant="outline" defaultSize="sm" aria-expanded={open} className="gap-2">
              <HugeiconsIcon icon={FilterIcon} className="icon-sm" />
              {t("middag.ui.filter.button")}
              {appliedCount > 0 && (
                <Badge defaultVariant="secondary" className="type-body-sm ml-1 h-5 px-1.5">
                  {appliedCount}
                </Badge>
              )}
            </Button>
          )}
        </PopoverTrigger>
        {/*
          Capped and scrollable: the panel grows with the number of fields and,
          once a field draws a checkbox per option instead of one closed select,
          it outgrows the window — measured at 1093px in a 900px viewport, with
          the last options below the fold and no way to reach them.

          The cap is Radix's own available-height variable rather than a `vh`
          fraction: the panel opens below its trigger, so the room it actually
          has depends on where that trigger sits. From a trigger halfway down the
          page the variable read 590px where `70vh` gave 630 — 40px past the fold.
        */}
        <PopoverContent
          className="max-h-[var(--radix-popover-content-available-height)] w-72 space-y-4 overflow-y-auto p-4"
          align="start"
        >
          <p className="type-body font-medium">{t("middag.ui.filter.title")}</p>
          {filters.filter(isRenderableFilter).map((filter) => (
            <div key={filter.key} className="space-y-1.5">
              <label
                id={`${fieldIdPrefix}-${filter.key}-label`}
                htmlFor={filter.type === "select" ? `${fieldIdPrefix}-${filter.key}` : undefined}
                className="text-muted-foreground type-body-sm font-medium"
              >
                {filter.label}
              </label>
              {filter.type === "select" && filter.options && (
                <Select
                  value={(applied[filter.key] as string) ?? ""}
                  onValueChange={(val) => onApply(filter.key, val)}
                >
                  <SelectTrigger
                    id={`${fieldIdPrefix}-${filter.key}`}
                    aria-labelledby={`${fieldIdPrefix}-${filter.key}-label ${fieldIdPrefix}-${filter.key}`}
                    className="type-body-sm h-8"
                  >
                    <SelectValue placeholder={t("middag.ui.filter.placeholder")} />
                  </SelectTrigger>
                  <SelectContent>
                    {filter.options.map((opt) => (
                      <SelectItem key={opt.value} value={opt.value}>
                        {opt.label}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              )}

              {/*
                `multiselect` has been in `FilterDef` from the start and nothing
                drew it — the field rendered as a label with no control under it,
                so a consumer that asked for one silently got a filter nobody
                could set. Checkboxes rather than a multi-value select: the whole
                point is seeing several values on at once, and a closed trigger
                hides exactly that.

                Unchecking the last value removes the filter instead of applying
                an empty list, which would read as "match nothing" and show an
                empty table where the user meant to stop filtering.
              */}
              {filter.type === "multiselect" && filter.options && (
                <div
                  role="group"
                  aria-labelledby={`${fieldIdPrefix}-${filter.key}-label`}
                  className="space-y-1.5"
                >
                  {filter.options.map((opt) => {
                    const current = applied[filter.key];
                    const values = Array.isArray(current) ? current : current ? [current] : [];
                    const checked = values.includes(opt.value);
                    return (
                      <label
                        key={opt.value}
                        className="hover:bg-accent/40 rounded-small type-body-sm flex cursor-pointer items-center gap-2 px-1 py-0.5"
                      >
                        <Checkbox
                          checked={checked}
                          onCheckedChange={() => {
                            const next = checked
                              ? values.filter((value) => value !== opt.value)
                              : [...values, opt.value];
                            if (next.length === 0) onRemove(filter.key);
                            else onApply(filter.key, next);
                          }}
                        />
                        <TruncatedText className="min-w-0 flex-1">{opt.label}</TruncatedText>
                      </label>
                    );
                  })}
                </div>
              )}
              {/*
                `date_range` had been in `FilterDef` from the start with nothing
                drawing it — the same hole `multiselect` had, and it survived the
                fix to that one because each type is its own branch and nobody
                was looking for the sibling.

                Two native date inputs rather than a calendar popover: the value
                is a pair of days, both ends need to be typeable, and a popover
                inside a popover is a second layer to dismiss.

                The pair travels as `[from, to]`, and an end left blank stays an
                empty string rather than collapsing the array — position is what
                says which end it is, so dropping one would silently turn "up to
                March" into "from March". Both ends empty removes the filter, for
                the same reason unchecking the last box does.
              */}
              {filter.type === "date_range" && (
                <div className="flex items-center gap-1.5">
                  {([0, 1] as const).map((end) => {
                    const current = applied[filter.key];
                    const pair = Array.isArray(current) ? current : ["", ""];
                    return (
                      <Fragment key={end}>
                        {end === 1 && <span className="text-muted-foreground type-body-sm">—</span>}
                        <input
                          type="date"
                          className="border-input bg-background rounded-small type-body-sm h-8 min-w-0 flex-1 border px-2"
                          aria-label={`${filter.label} ${end === 0 ? t("middag.ui.filter.date_from") : t("middag.ui.filter.date_to")}`}
                          value={pair[end] ?? ""}
                          onChange={(event) => {
                            const next = [pair[0] ?? "", pair[1] ?? ""];
                            next[end] = event.target.value;
                            if (next[0] === "" && next[1] === "") onRemove(filter.key);
                            else onApply(filter.key, next);
                          }}
                        />
                      </Fragment>
                    );
                  })}
                </div>
              )}
            </div>
          ))}
          <Separator />
          <div className="flex justify-end">
            <Button
              variant="ghost"
              defaultSize="sm"
              onClick={() => {
                onClearAll();
                setOpen(false);
              }}
            >
              {t("middag.ui.filter.clear")}
            </Button>
          </div>
        </PopoverContent>
      </Popover>

      {/* Applied filter chips (hidden when hideChips=true — rendered by parent) */}
      {!hideChips && appliedCount > 0 && (
        <div className="flex flex-wrap items-center gap-1.5">
          {Object.entries(applied).map(([key, value]) => {
            const filter = filters.find((f) => f.key === key);
            const displayValue = Array.isArray(value) ? value.join(", ") : value;
            return (
              <Badge key={key} defaultVariant="secondary" className="gap-1 pr-1">
                <span className="type-body-sm">
                  {filter?.label ?? key}: {displayValue}
                </span>
                <button
                  onClick={() => onRemove(key)}
                  className="hover:bg-muted-foreground/20 rounded-small ml-1 p-0.5"
                  aria-label={t("middag.ui.filter.remove", { label: filter?.label ?? key })}
                >
                  &times;
                </button>
              </Badge>
            );
          })}
          <button onClick={onClearAll} className="text-primary type-body-sm hover:underline">
            {t("middag.ui.filter.clear")}
          </button>
        </div>
      )}
    </div>
  );
}
