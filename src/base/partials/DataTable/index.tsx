/**
 * DataTable — high-level table partial wrapping ReUI DataGrid.
 *
 * Features: search, filters, column visibility, sorting, row selection,
 * bulk actions, row actions, skeleton loading, empty state, mobile card layout.
 */

import {
  useCallback,
  useEffect,
  useId,
  useMemo,
  useRef,
  useState,
  type ReactElement,
  type ReactNode,
} from "react";
import {
  ArrowDown02Icon,
  ArrowRight01Icon,
  ArrowUp02Icon,
  ArrowUpDownIcon,
  MoreHorizontalIcon,
  SlidersHorizontalIcon,
} from "@hugeicons/core-free-icons";
import { HugeiconsIcon, type IconSvgElement } from "@hugeicons/react";
import {
  getCoreRowModel,
  getFilteredRowModel,
  getPaginationRowModel,
  getSortedRowModel,
  useReactTable,
  type ColumnDef,
  type RowSelectionState,
  type SortingState,
  type VisibilityState,
} from "@tanstack/react-table";

import { useRemember } from "@/base/hooks/useRemember";
import { EmptyPlaceholder } from "@/base/partials/EmptyPlaceholder";
import { FilterBar } from "@/base/partials/FilterBar";
import { buttonPropsForIntent, isDangerIntent } from "@/base/utils/action-intent";
import { getIcon } from "@/base/utils/icons";
import { PageLink } from "@/engine/PageLinks";
import { renderLabel } from "@/i18n/render-label";
import { useTranslation } from "@/i18n/useTranslation";
import { rowActionTestId, rowTestId, TEST_IDS } from "@/lib/test-ids";
import { cn } from "@/lib/utils";
import { Button } from "@/primitives/reui/button";
import { Checkbox } from "@/primitives/reui/checkbox";
import {
  DropdownMenu,
  DropdownMenuCheckboxItem,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/primitives/reui/dropdown-menu";
import { Skeleton } from "@/primitives/reui/skeleton";
import { Spinner } from "@/primitives/reui/spinner";
import {
  Tooltip,
  TooltipContent,
  TooltipProvider,
  TooltipTrigger,
} from "@/primitives/reui/tooltip";

import { resolveCellRenderer } from "./cell-registry";
import { titleWhenCut } from "./title-when-cut";
import type {
  DataTableColumn,
  DataTableParamChange,
  DataTableProps,
  DataTableRowAction,
} from "./types";

/** Row action intent as an action intent: `default` is the neutral one (none). */
function actionIntent(intent: string | undefined): string | undefined {
  return intent === "default" ? undefined : intent;
}

// ---------------------------------------------------------------------------
// Null-safe text fallback (used when no cell renderer is registered)
// ---------------------------------------------------------------------------

function NullSafe({ children }: { children: unknown }): ReactElement {
  if (children == null || children === "") {
    return <span className="text-muted-foreground">&mdash;</span>;
  }
  return <>{String(children)}</>;
}

// ---------------------------------------------------------------------------
// Row action overlay
// ---------------------------------------------------------------------------

function RowActionButtons<TData>({
  row,
  actions,
}: {
  row: TData;
  actions: DataTableRowAction<TData>[];
}): ReactElement {
  const { t } = useTranslation();
  const visible = actions.filter((a) => !a.hidden?.(row));
  if (visible.length === 0) return <></>;

  const inline = visible.slice(0, 2);
  const overflow = visible.slice(2);

  return (
    <TooltipProvider>
      <div className="flex items-center justify-end gap-1">
        {inline.map((action) => {
          const isDisabled = action.disabled?.(row) ?? false;
          const isLoading = action.loading?.(row) ?? false;
          const reason = action.disabledReason?.(row);
          const isButton = action.variant === "button";
          // An icon-variant action with no icon has nothing to draw, so it falls
          // back to its label and is sized for text instead of as a square icon
          // button. Without this it renders as an empty, invisible button.
          const showsLabel = isButton || !action.icon;

          const iconOnly = !showsLabel;
          const button = (
            <Button
              key={action.id}
              data-testid={rowActionTestId(action.id)}
              {...(isButton
                ? buttonPropsForIntent(actionIntent(action.intent), "outline")
                : { variant: "ghost" as const })}
              size={showsLabel ? "xs" : "icon-xs"}
              onClick={(e) => {
                e.stopPropagation();
                if (!isDisabled && !isLoading) action.onAction(row);
              }}
              // An icon-only action is named by aria-label (middag-react#206): a
              // title alone is never shown to keyboard or touch users. Its
              // tooltip repeats the name, so the button drops the tooltip's
              // aria-describedby and a screen reader hears the name once. A
              // disabled button cannot show a tooltip; its reason stays a title.
              aria-label={iconOnly ? action.label : undefined}
              {...(iconOnly ? { "aria-describedby": undefined } : {})}
              title={isDisabled && reason ? reason : iconOnly ? undefined : action.label}
              disabled={isDisabled || isLoading}
              className={cn(
                !isButton &&
                  isDangerIntent(actionIntent(action.intent)) &&
                  "text-destructive hover:text-destructive",
              )}
            >
              {isLoading ? (
                <svg
                  className="icon-sm animate-spin"
                  xmlns="http://www.w3.org/2000/svg"
                  fill="none"
                  viewBox="0 0 24 24"
                >
                  <circle
                    className="opacity-25"
                    cx="12"
                    cy="12"
                    r="10"
                    stroke="currentColor"
                    strokeWidth="4"
                  />
                  <path
                    className="opacity-75"
                    fill="currentColor"
                    d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4z"
                  />
                </svg>
              ) : action.icon ? (
                <HugeiconsIcon
                  icon={getIcon(action.icon) as unknown as IconSvgElement}
                  className="icon-sm"
                />
              ) : null}
              {showsLabel && <span className="type-body-sm">{action.label}</span>}
            </Button>
          );
          if (!iconOnly || isDisabled) return button;
          return (
            <Tooltip key={action.id}>
              <TooltipTrigger asChild>{button}</TooltipTrigger>
              <TooltipContent>{action.label}</TooltipContent>
            </Tooltip>
          );
        })}
        {overflow.length > 0 && (
          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <Button
                variant="ghost"
                size="icon-xs"
                data-testid={TEST_IDS.rowActionsMenu}
                aria-label={t("middag.ui.table.row_actions")}
                onClick={(e) => e.stopPropagation()}
              >
                <HugeiconsIcon icon={MoreHorizontalIcon} className="icon-sm" />
              </Button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end">
              {overflow.map((action) => {
                const isDisabled = action.disabled?.(row) ?? false;
                const isLoading = action.loading?.(row) ?? false;

                return (
                  <DropdownMenuItem
                    key={action.id}
                    data-testid={rowActionTestId(action.id)}
                    onClick={() => {
                      if (!isDisabled && !isLoading) action.onAction(row);
                    }}
                    disabled={isDisabled || isLoading}
                    className={cn(
                      isDangerIntent(actionIntent(action.intent)) && "text-destructive",
                    )}
                  >
                    {action.icon && (
                      <HugeiconsIcon
                        icon={getIcon(action.icon) as unknown as IconSvgElement}
                        className="icon-sm mr-2"
                      />
                    )}
                    {action.label}
                  </DropdownMenuItem>
                );
              })}
            </DropdownMenuContent>
          </DropdownMenu>
        )}
      </div>
    </TooltipProvider>
  );
}

// ---------------------------------------------------------------------------
// Row open control
// ---------------------------------------------------------------------------

/**
 * The control that opens a clickable row. A click anywhere on the row is a
 * shortcut for the mouse; this link or button is what the keyboard reaches and
 * what a screen reader announces, as "Open" and the text of the first cell. It
 * appears only while it has the focus (rule in tailwind.css: a host's own
 * unlayered .sr-only would keep it clipped).
 *
 * The name puts two labels side by side, and is not a sentence made of pieces:
 * the word of the action, and the cell as the person sees it. A sentence with
 * a place for the value would need the value as text, and a cell may draw a
 * badge or a date. This is the technique ARIA9 of the W3C:
 * https://www.w3.org/WAI/WCAG22/Techniques/aria/ARIA9
 */
function RowOpenControl<TData>({
  row,
  href,
  nameId,
  onOpen,
  inCell = false,
}: {
  row: TData;
  href?: string;
  /** Id of the element whose text names the row. */
  nameId: string;
  onOpen: (row: TData) => void;
  /** In a table cell it is an arrow at the end, so that it does not cover the text. */
  inCell?: boolean;
}): ReactElement {
  const { t } = useTranslation();
  const id = useId();
  const shared = {
    id,
    "data-slot": "row-open",
    "aria-label": t("middag.ui.table.open_row"),
    "aria-labelledby": `${id} ${nameId}`,
  };
  const content = inCell ? (
    <HugeiconsIcon icon={ArrowRight01Icon} strokeWidth={2} aria-hidden="true" />
  ) : (
    t("middag.ui.table.open_row")
  );

  return (
    <Button
      variant="outline"
      size={inCell ? "icon-xs" : "xs"}
      asChild
      className={cn(
        "bg-background dark:bg-background",
        inCell ? "absolute top-1/2 right-1 -translate-y-1/2" : "h-6 px-2",
      )}
    >
      {href ? (
        <PageLink {...shared} href={href} onClick={(e) => e.stopPropagation()}>
          {content}
        </PageLink>
      ) : (
        <button
          {...shared}
          type="button"
          onClick={(e) => {
            e.stopPropagation();
            onOpen(row);
          }}
        >
          {content}
        </button>
      )}
    </Button>
  );
}

// ---------------------------------------------------------------------------
// Skeleton width classes for column meta
// ---------------------------------------------------------------------------

const SKELETON_WIDTHS = ["w-3/4", "w-1/2", "w-2/3", "w-5/6", "w-1/3"];

// ---------------------------------------------------------------------------
// Mobile card layout
// ---------------------------------------------------------------------------

function MobileCardView<TData>({
  rows,
  columns,
  rowKey,
  rowActions,
  rowSelection,
  onToggleRow,
  hasBulkActions,
  onRowClick,
  rowHref,
  t,
}: {
  rows: TData[];
  columns: DataTableColumn<TData>[];
  rowKey: (row: TData) => string;
  rowActions?: DataTableRowAction<TData>[];
  rowSelection: RowSelectionState;
  onToggleRow: (key: string) => void;
  hasBulkActions: boolean;
  onRowClick?: (row: TData) => void;
  rowHref?: (row: TData) => string | undefined;
  t: (key: string) => string;
}): ReactElement {
  const baseId = useId();
  return (
    <div className="flex flex-col gap-3 p-3">
      {rows.map((row, index) => {
        const key = rowKey(row);
        const isSelected = !!rowSelection[key];
        const href = rowHref?.(row);
        const open = rowOpener(onRowClick, rowHref, href);
        const nameId = `${baseId}-name-${index}`;

        return (
          // The click is for the mouse and for touch. The card is not a button,
          // because it holds other controls: the keyboard uses its "Open" control.
          // eslint-disable-next-line jsx-a11y/click-events-have-key-events, jsx-a11y/no-static-element-interactions
          <div
            key={key}
            data-testid={rowTestId(key)}
            className={cn(
              "rounded-medium space-y-2 border p-4 transition-colors",
              open &&
                "hover:border-primary/50 has-[[data-slot=row-open]:focus-visible]:outline-ring cursor-pointer has-[[data-slot=row-open]:focus-visible]:outline-2",
              isSelected && "bg-muted/50 border-selected",
            )}
            onClick={open ? () => open(row) : undefined}
          >
            <div className="flex items-start justify-between gap-2">
              <div className="flex items-center gap-2">
                {hasBulkActions && (
                  <Checkbox
                    checked={isSelected}
                    onCheckedChange={() => onToggleRow(key)}
                    onClick={(e) => e.stopPropagation()}
                    aria-label={t("middag.ui.table.select_row")}
                  />
                )}
                <span id={nameId} className="type-body font-medium">
                  {columns[0] && renderCellValue(columns[0], row)}
                </span>
                {open && <RowOpenControl row={row} href={href} nameId={nameId} onOpen={open} />}
              </div>
              {rowActions && rowActions.length > 0 && (
                <RowActionButtons row={row} actions={rowActions} />
              )}
            </div>
            <dl className="type-body grid grid-cols-2 gap-x-4 gap-y-1.5">
              {columns.slice(1).map((col) => (
                <div key={col.key}>
                  <dt className="text-muted-foreground type-body-sm">{col.label}</dt>
                  <dd>{renderCellValue(col, row)}</dd>
                </div>
              ))}
            </dl>
          </div>
        );
      })}
    </div>
  );
}

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------

/**
 * What a column draws in a cell or in its header. The column gives a function,
 * and a new one each time the columns are built again. Used as a component, as
 * `flexRender` does, each new function mounts the cell again: a button in it
 * that has the focus is replaced, and the focus goes to the top of the page.
 * Here the component is always this one, and the function is only called.
 */
function CellContent<TContext extends object>({
  draw,
  context,
}: {
  draw: ReactNode | ((context: TContext) => ReactNode);
  context: TContext;
}): ReactNode {
  return typeof draw === "function" ? draw(context) : draw;
}

/**
 * What opens this row, or nothing. With `rowHref`, a row that has no address
 * opens nothing: neither the mouse nor the keyboard finds a way in, and it does
 * not look clickable.
 */
function rowOpener<TData>(
  onRowClick: DataTableProps<TData>["onRowClick"],
  rowHref: DataTableProps<TData>["rowHref"],
  href: string | undefined,
): DataTableProps<TData>["onRowClick"] {
  return !rowHref || href ? onRowClick : undefined;
}

function getRowValue<TData>(row: TData, key: string): unknown {
  return (row as Record<string, unknown>)[key];
}

function renderCellValue<TData>(col: DataTableColumn<TData>, row: TData): ReactNode {
  const value = getRowValue(row, col.key);

  if (col.render) return col.render(value, row);

  if (col.type && col.type !== "text" && col.type !== "custom") {
    const Renderer = resolveCellRenderer(col.type);
    if (Renderer) {
      return (
        <Renderer
          value={value}
          row={row as unknown as Record<string, unknown>}
          column={{
            key: col.key,
            href: col.href,
            entityType: col.entityType,
            entityIdField: col.entityIdField,
            statusMap: col.statusMap,
            timestampFormat: col.timestampFormat,
          }}
        />
      );
    }
  }

  return <NullSafe>{value}</NullSafe>;
}

function makeRowKey<TData>(rowKeyProp: DataTableProps<TData>["rowKey"]): (row: TData) => string {
  if (typeof rowKeyProp === "function") return rowKeyProp;
  return (row: TData) => String((row as Record<string, unknown>)[rowKeyProp as string]);
}

// ---------------------------------------------------------------------------
// useDebounce
// ---------------------------------------------------------------------------

function useDebounce(value: string, delay: number): string {
  const [debounced, setDebounced] = useState(value);
  useEffect(() => {
    const id = setTimeout(() => setDebounced(value), delay);
    return () => clearTimeout(id);
  }, [value, delay]);
  return debounced;
}

// ---------------------------------------------------------------------------
// Density toggle (compact / comfortable / spacious)
// ---------------------------------------------------------------------------

type DensityLevel = "compact" | "comfortable" | "spacious";
const DENSITY_HEIGHTS: Record<DensityLevel, string> = {
  compact: "32px",
  comfortable: "40px",
  spacious: "48px",
};

/** Density icon SVGs — distinct line spacing per level */
const DENSITY_ICONS: Record<DensityLevel, ReactElement> = {
  compact: (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2} className="icon-sm">
      <line x1="4" y1="7" x2="20" y2="7" />
      <line x1="4" y1="11" x2="20" y2="11" />
      <line x1="4" y1="15" x2="20" y2="15" />
      <line x1="4" y1="19" x2="20" y2="19" />
    </svg>
  ),
  comfortable: (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2} className="icon-sm">
      <line x1="4" y1="7" x2="20" y2="7" />
      <line x1="4" y1="12" x2="20" y2="12" />
      <line x1="4" y1="17" x2="20" y2="17" />
    </svg>
  ),
  spacious: (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2} className="icon-sm">
      <line x1="4" y1="8" x2="20" y2="8" />
      <line x1="4" y1="16" x2="20" y2="16" />
    </svg>
  ),
};

function DensityToggle({
  value,
  onChange,
}: {
  value: DensityLevel;
  onChange: (d: DensityLevel) => void;
}): ReactElement {
  const { t } = useTranslation();
  const levels: DensityLevel[] = ["compact", "comfortable", "spacious"];
  return (
    <div
      role="group"
      aria-label={t("middag.ui.table.density")}
      className="border-border/60 rounded-small flex h-[30px] items-center gap-0 border p-0.5"
    >
      {levels.map((level) => {
        const label = t(`middag.ui.table.density_${level}`);
        return (
          <button
            key={level}
            type="button"
            onClick={() => onChange(level)}
            aria-label={label}
            aria-pressed={value === level}
            title={label}
            className={cn(
              "rounded-small flex items-center justify-center px-1.5 py-1 transition-all",
              value === level
                ? "bg-accent text-primary"
                : "text-muted-foreground hover:text-foreground",
            )}
          >
            {DENSITY_ICONS[level]}
          </button>
        );
      })}
    </div>
  );
}

// ---------------------------------------------------------------------------
// Minimal table column header (preview 03 style)
// ---------------------------------------------------------------------------

function MinimalColumnHeader<TData, TValue>({
  column,
  title,
}: {
  column: import("@tanstack/react-table").Column<TData, TValue>;
  title: string;
}): ReactElement {
  const isSorted = column.getIsSorted();
  const canSort = column.getCanSort();

  const handleClick = () => {
    if (!canSort) return;
    if (isSorted === "asc") column.toggleSorting(true);
    else if (isSorted === "desc") column.clearSorting();
    else column.toggleSorting(false);
  };

  if (canSort) {
    return (
      <button
        type="button"
        onClick={handleClick}
        className="text-muted-foreground hover:text-secondary-foreground type-body-sm flex h-full cursor-pointer items-center font-medium whitespace-nowrap select-none"
      >
        {title}
        {/* Library arrows, not a ▲ that only changed colour (middag-react#206):
            a double arrow when the column is not sorted, one arrow up or down
            in the primary colour when it is. aria-sort on the <th> says it to
            screen readers. */}
        <HugeiconsIcon
          icon={
            isSorted === "asc"
              ? ArrowUp02Icon
              : isSorted === "desc"
                ? ArrowDown02Icon
                : ArrowUpDownIcon
          }
          data-sort={isSorted || "none"}
          className={cn(
            "icon-sm ml-1 shrink-0",
            isSorted ? "text-primary" : "text-muted-foreground",
          )}
          aria-hidden="true"
        />
      </button>
    );
  }

  return (
    <div className="text-muted-foreground type-body-sm flex h-full items-center font-medium whitespace-nowrap select-none">
      {title}
    </div>
  );
}

// ---------------------------------------------------------------------------
// DataTable component
// ---------------------------------------------------------------------------

export function DataTable<TData extends object>({
  columns,
  rows,
  rowKey: rowKeyProp,
  pagination,
  sort,
  filters,
  appliedFilters = {},
  rowActions,
  actionsAlwaysVisible = false,
  bulkActions,
  isLoading = false,
  searchPlaceholder: _searchPlaceholder,
  searchable = true,
  searchValue: controlledSearch = "",
  emptyStateIcon,
  emptyStateTitle: _emptyStateTitle,
  emptyStateDescription,
  emptyStateCTA,
  onParamChange,
  onBulkAction,
  onSaveView,
  savedView = false,
  saveViewLabel,
  onRowClick,
  rowHref,
  selectedRowKey,
  remember = false,
  rememberKey,
  clientSide = false,
}: DataTableProps<TData> & { clientSide?: boolean }): ReactElement {
  const { t } = useTranslation();
  const emptyStateTitle = _emptyStateTitle ?? t("middag.ui.table.empty_title");
  const getKey = useMemo(() => makeRowKey(rowKeyProp), [rowKeyProp]);
  const tableId = useId();

  // -----------------------------------------------------------------------
  // Local state
  // -----------------------------------------------------------------------
  // Null when no column says: the search reads every value of the row.
  const searchableKeys = useMemo(
    () =>
      columns.some((column) => column.searchable !== undefined)
        ? columns.filter((column) => column.searchable).map((column) => column.key)
        : null,
    [columns],
  );
  const [searchInput, setSearchInput] = useState(controlledSearch);
  const debouncedSearch = useDebounce(searchInput, 300);
  const prevDebouncedRef = useRef(debouncedSearch);

  // Client-side pagination state (only used when clientSide=true)
  const [clientPagination, setClientPagination] = useState({
    pageIndex: 0,
    pageSize: pagination?.perPage ?? 10,
  });

  const [rowSelection, setRowSelection] = useState<RowSelectionState>({});
  // Column visibility + density are client-only view prefs (never sent to the
  // server). useRemember persists them across history nav when the block opts
  // in via `remember`; otherwise it is a plain useState (default).
  const rememberScope = rememberKey ?? "datatable";
  const [columnVisibility, setColumnVisibility] = useRemember<VisibilityState>(
    () => {
      const vis: VisibilityState = {};
      for (const col of columns) {
        if (col.visible === false) vis[col.key] = false;
      }
      return vis;
    },
    `${rememberScope}:columns`,
    remember,
  );
  const [isMobile, setIsMobile] = useState(false);
  const [density, setDensity] = useRemember<DensityLevel>(
    "comfortable",
    `${rememberScope}:density`,
    remember,
  );

  // Sync controlled search prop
  useEffect(() => {
    setSearchInput(controlledSearch);
  }, [controlledSearch]);

  // Detect mobile breakpoint
  useEffect(() => {
    const mql = window.matchMedia("(max-width: 767px)");
    const handler = (e: MediaQueryListEvent | MediaQueryList) => setIsMobile(e.matches);
    handler(mql);
    mql.addEventListener("change", handler as (e: MediaQueryListEvent) => void);
    return () => mql.removeEventListener("change", handler as (e: MediaQueryListEvent) => void);
  }, []);

  // Server mode: every request carries the full query. The server reads only
  // what it receives, so a change that sends just its own key (the pager
  // sending `page`) silently drops the search, sort, page size and filters.
  const emitParamChange = useCallback(
    (changes: DataTableParamChange) => {
      onParamChange?.({
        page: pagination?.page ?? 0,
        perPage: pagination?.perPage,
        sort: sort ?? null,
        search: debouncedSearch,
        filters: appliedFilters,
        ...changes,
      });
    },
    [onParamChange, pagination?.page, pagination?.perPage, sort, debouncedSearch, appliedFilters],
  );

  // Emit search changes
  useEffect(() => {
    if (debouncedSearch !== prevDebouncedRef.current) {
      prevDebouncedRef.current = debouncedSearch;
      emitParamChange({ search: debouncedSearch, page: 0 });
    }
  }, [debouncedSearch, emitParamChange]);

  // -----------------------------------------------------------------------
  // Sorting bridge: DataTable sort <-> TanStack SortingState
  // -----------------------------------------------------------------------
  const initialSorting: SortingState = useMemo(
    () => (sort ? [{ id: sort.key, desc: sort.direction === "desc" }] : []),
    [sort],
  );
  const [clientSorting, setClientSorting] = useState<SortingState>(initialSorting);
  const sortingState = clientSide ? clientSorting : initialSorting;

  const handleSortingChange = useCallback(
    (updater: SortingState | ((old: SortingState) => SortingState)) => {
      const next = typeof updater === "function" ? updater(sortingState) : updater;
      if (clientSide) {
        setClientSorting(next);
        return;
      }
      if (next.length === 0) {
        emitParamChange({ sort: null });
      } else {
        const s = next[0];
        emitParamChange({
          sort: { key: s.id, direction: s.desc ? "desc" : "asc" },
        });
      }
    },
    [sortingState, emitParamChange, clientSide],
  );

  // -----------------------------------------------------------------------
  // Build TanStack column defs
  // -----------------------------------------------------------------------
  const hasBulkActions = bulkActions && bulkActions.length > 0;

  // Sync inspector selectedRowKey into TanStack row selection for visual highlight
  useEffect(() => {
    if (selectedRowKey) {
      setRowSelection({ [selectedRowKey]: true });
    } else if (!hasBulkActions) {
      setRowSelection({});
    }
  }, [selectedRowKey, hasBulkActions]);

  const tanstackColumns = useMemo<ColumnDef<TData, unknown>[]>(() => {
    const defs: ColumnDef<TData, unknown>[] = [];

    // Selection column
    if (hasBulkActions) {
      defs.push({
        id: "_select",
        header: ({ table: tbl }) => (
          <Checkbox
            checked={
              tbl.getIsAllPageRowsSelected() || (tbl.getIsSomePageRowsSelected() && "indeterminate")
            }
            onCheckedChange={(v) => tbl.toggleAllPageRowsSelected(!!v)}
            aria-label={t("middag.ui.table.select_all")}
          />
        ),
        cell: ({ row }) => (
          <Checkbox
            checked={row.getIsSelected()}
            onCheckedChange={(v) => row.toggleSelected(!!v)}
            onClick={(e) => e.stopPropagation()}
            aria-label={t("middag.ui.table.select_row")}
          />
        ),
        size: 40,
        enableSorting: false,
        enableHiding: false,
      });
    }

    // Data columns
    for (let colIdx = 0; colIdx < columns.length; colIdx++) {
      const col = columns[colIdx];
      const isFirstDataCol = colIdx === 0;
      const isNumeric =
        (col.type as string) === "number" ||
        col.key === "acessos" ||
        col.key === "records" ||
        col.key === "seats_total" ||
        col.key === "seats_usados";
      defs.push({
        id: col.key,
        accessorFn: (row: TData) => getRowValue(row, col.key),
        header: ({ column }) => <MinimalColumnHeader column={column} title={col.label} />,
        cell: ({ row }) => {
          // Capped columns clip to one line; uncapped ones keep wrapping, which
          // is what every column did before the cap existed. The untouched value
          // rides along as `title` so hovering still reveals it in full — the
          // point of clipping in CSS rather than shortening the data.
          const raw = col.maxWidth ? getRowValue(row.original, col.key) : undefined;
          const full = typeof raw === "string" || typeof raw === "number" ? String(raw) : undefined;
          return (
            <span
              className={cn(
                "type-body block",
                col.maxWidth ? "w-full truncate" : "break-words",
                isFirstDataCol && "font-medium",
                isNumeric && "text-right tabular-nums",
              )}
              title={full}
            >
              {renderCellValue(col, row.original)}
            </span>
          );
        },
        size: col.width,
        minSize: col.minWidth ?? 80,
        maxSize: col.maxWidth ?? Number.MAX_SAFE_INTEGER,
        enableSorting: col.sortable ?? false,
        enableHiding: col.hideable !== false,
        meta: {
          headerTitle: col.label,
          headerClassName: isNumeric ? "text-right" : undefined,
          skeleton: (
            <Skeleton
              className={cn("h-4", SKELETON_WIDTHS[columns.indexOf(col) % SKELETON_WIDTHS.length])}
            />
          ),
        },
      });
    }

    // Row actions column
    if (rowActions && rowActions.length > 0) {
      defs.push({
        id: "_actions",
        header: () => null,
        cell: ({ row }) => (
          <div
            className={
              actionsAlwaysVisible
                ? ""
                : // Revealed on row hover and whenever keyboard focus is in the row.
                  "opacity-0 transition-opacity group-focus-within/row:opacity-100 group-hover/row:opacity-100 focus-within:opacity-100"
            }
          >
            <RowActionButtons row={row.original} actions={rowActions} />
          </div>
        ),
        size: rowActions.some((a) => a.variant === "button")
          ? Math.max(200, rowActions.filter((a) => a.variant === "button").length * 110)
          : rowActions.length > 2
            ? 120
            : 80,
        enableSorting: false,
        enableHiding: false,
      });
    }

    return defs;
  }, [columns, hasBulkActions, rowActions, actionsAlwaysVisible, t]);

  // -----------------------------------------------------------------------
  // Row id map for TanStack row selection
  // -----------------------------------------------------------------------
  const getRowId = useCallback((row: TData) => getKey(row), [getKey]);

  // -----------------------------------------------------------------------
  // TanStack table instance
  // -----------------------------------------------------------------------
  // eslint-disable-next-line react-hooks/incompatible-library -- TanStack Table vs React Compiler known limitation
  const table = useReactTable({
    data: rows,
    columns: tanstackColumns,
    state: {
      sorting: sortingState,
      rowSelection,
      columnVisibility,
      ...(clientSide
        ? { pagination: clientPagination, globalFilter: debouncedSearch }
        : {
            pagination: pagination
              ? { pageIndex: pagination.page, pageSize: pagination.perPage }
              : undefined,
          }),
    },
    ...(clientSide
      ? {}
      : {
          pageCount: pagination ? Math.ceil(pagination.total / pagination.perPage) : undefined,
        }),
    manualPagination: clientSide ? false : !!pagination,
    manualSorting: clientSide ? false : true,
    enableRowSelection: !!hasBulkActions || !!selectedRowKey,
    enableGlobalFilter: clientSide,
    // Match nested values (not just scalar cells) so object/array cells like the
    // tag-chip column [{label, href}] are searchable by their label — the built-in
    // includesString stringifies the whole cell ("[object Object]") and misses them.
    // Collect VALUES only (never keys, to avoid every row matching a field name)
    // and skip href/url to avoid link-text false positives.
    globalFilterFn: (row, _columnId, filterValue) => {
      if (filterValue == null || filterValue === "") return true;
      const needle = String(filterValue).toLowerCase();
      // A column says whether the search reads it. When no column of the table
      // says, the search reads the whole row, which is what it did before the
      // key was honoured.
      const source = searchableKeys
        ? Object.fromEntries(
            searchableKeys.map((key) => [key, (row.original as Record<string, unknown>)[key]]),
          )
        : row.original;
      const collect = (v: unknown): string => {
        if (v == null) return "";
        if (Array.isArray(v)) return v.map(collect).join(" ");
        if (typeof v === "object") {
          return Object.entries(v as Record<string, unknown>)
            .filter(([k]) => k !== "href" && k !== "url")
            .map(([, val]) => collect(val))
            .join(" ");
        }
        return String(v);
      };
      return collect(source).toLowerCase().includes(needle);
    },
    onSortingChange: handleSortingChange,
    onRowSelectionChange: setRowSelection,
    onColumnVisibilityChange: setColumnVisibility,
    onPaginationChange: clientSide
      ? setClientPagination
      : (updater) => {
          if (!pagination) return;
          const current = {
            pageIndex: pagination.page,
            pageSize: pagination.perPage,
          };
          const next = typeof updater === "function" ? updater(current) : updater;
          const changes: DataTableParamChange = {};
          if (next.pageIndex !== current.pageIndex) changes.page = next.pageIndex;
          if (next.pageSize !== current.pageSize) {
            changes.perPage = next.pageSize;
            changes.page = 0;
          }
          emitParamChange(changes);
        },
    getCoreRowModel: getCoreRowModel(),
    ...(clientSide
      ? {
          getSortedRowModel: getSortedRowModel(),
          getFilteredRowModel: getFilteredRowModel(),
          getPaginationRowModel: getPaginationRowModel(),
        }
      : {}),
    getRowId,
  });
  // The first data column on screen names the row, and holds its "Open" control.
  const visibleDataColumns = table
    .getVisibleLeafColumns()
    .filter((column) => column.id !== "_select" && column.id !== "_actions");
  const openColumnId = visibleDataColumns[0]?.id;

  // -----------------------------------------------------------------------
  // Selected keys for bulk actions
  // -----------------------------------------------------------------------
  const selectedKeys = useMemo(
    () => Object.keys(rowSelection).filter((k) => rowSelection[k]),
    [rowSelection],
  );
  // Width cap per column, by id. Both the `<th>` and the `<td>` apply it, and
  // the cell fills whatever width the column has.
  const columnMaxWidth = useCallback(
    (id: string) => columns.find((c) => c.key === id)?.maxWidth,
    [columns],
  );

  const hasSelection = selectedKeys.length > 0;

  const handleBulkAction = useCallback(
    (actionId: string) => {
      onBulkAction?.(actionId, selectedKeys);
    },
    [onBulkAction, selectedKeys],
  );

  // -----------------------------------------------------------------------
  // Filter handlers (client-side uses local state + TanStack column filters)
  // -----------------------------------------------------------------------
  const [clientFilters, setClientFilters] = useState<Record<string, string | string[]>>({});
  const activeFilters = clientSide ? clientFilters : appliedFilters;

  const handleFilterApply = useCallback(
    (key: string, value: string | string[]) => {
      if (clientSide) {
        setClientFilters((prev) => ({ ...prev, [key]: value }));
        table.getColumn(key)?.setFilterValue(value);
        table.setPageIndex(0);
        return;
      }
      emitParamChange({
        filters: { ...appliedFilters, [key]: value },
        page: 0,
      });
    },
    [appliedFilters, emitParamChange, clientSide, table],
  );

  const handleFilterRemove = useCallback(
    (key: string) => {
      if (clientSide) {
        setClientFilters((prev) => {
          const next = { ...prev };
          delete next[key];
          return next;
        });
        table.getColumn(key)?.setFilterValue(undefined);
        table.setPageIndex(0);
        return;
      }
      const next = { ...appliedFilters };
      delete next[key];
      emitParamChange({ filters: next, page: 0 });
    },
    [appliedFilters, emitParamChange, clientSide, table],
  );

  const handleFilterClearAll = useCallback(() => {
    if (clientSide) {
      setClientFilters({});
      table.resetColumnFilters();
      table.setPageIndex(0);
      return;
    }
    emitParamChange({ filters: {}, page: 0 });
  }, [emitParamChange, clientSide, table]);

  // -----------------------------------------------------------------------
  // Column count for visibility toggle threshold
  // -----------------------------------------------------------------------
  const recordCount = clientSide
    ? table.getFilteredRowModel().rows.length
    : (pagination?.total ?? rows.length);
  const isEmpty = !isLoading && rows.length === 0;

  // -----------------------------------------------------------------------
  // Skeleton rows for loading state
  // -----------------------------------------------------------------------
  const skeletonRowCount = pagination?.perPage ?? 10;

  // -----------------------------------------------------------------------
  // Pagination helpers
  // -----------------------------------------------------------------------
  const pageIndex = clientSide ? table.getState().pagination.pageIndex : (pagination?.page ?? 0);
  const pageSize = clientSide
    ? table.getState().pagination.pageSize
    : (pagination?.perPage ?? rows.length);
  const pageCount = clientSide
    ? table.getPageCount()
    : pagination
      ? Math.ceil(pagination.total / pagination.perPage)
      : 1;
  const pageSizes = pagination?.pageSizes ?? [10, 25, 50, 100];
  const showPagination = clientSide ? rows.length > pageSize : !!pagination;
  const paginationFrom = pageIndex * pageSize + 1;
  const paginationTo = Math.min(
    (pageIndex + 1) * pageSize,
    clientSide ? recordCount : (pagination?.total ?? rows.length),
  );

  // -----------------------------------------------------------------------
  // Render
  // -----------------------------------------------------------------------
  return (
    <div>
      {/* Bulk Action Bar (preview 03 style) */}
      {hasSelection && bulkActions && bulkActions.length > 0 && (
        <div className="bg-primary text-primary-foreground type-body-sm flex items-center gap-3 px-4 py-1.5 font-medium">
          <span>{t("middag.ui.table.selected", { count: selectedKeys.length })}</span>
          {bulkActions.map((action) => (
            <button
              key={action.id}
              onClick={() => handleBulkAction(action.id)}
              disabled={action.disabled || action.loading}
              aria-busy={action.loading || undefined}
              className="rounded-small type-body-sm bg-primary-foreground/10 hover:bg-primary-foreground/20 focus-visible:bg-primary-foreground/20 focus-visible:ring-primary-foreground/70 inline-flex items-center px-3 py-1 font-medium transition-colors focus-visible:ring-2 focus-visible:outline-none disabled:pointer-events-none disabled:opacity-60"
            >
              {action.loading && <Spinner className="icon-sm mr-2" />}
              {renderLabel(action.label, t)}
            </button>
          ))}
          <button
            onClick={() => {
              setRowSelection({});
              table.toggleAllPageRowsSelected(false);
            }}
            className="rounded-small type-body-sm bg-primary-foreground/10 hover:bg-primary-foreground/20 focus-visible:bg-primary-foreground/20 focus-visible:ring-primary-foreground/70 ml-auto px-3 py-1 font-medium transition-colors focus-visible:ring-2 focus-visible:outline-none"
          >
            {t("middag.ui.table.clear_selection")}
          </button>
        </div>
      )}

      {/* Toolbar (Jira-like enterprise style) */}
      <div className="border-border/50 flex flex-wrap items-center gap-2 border-b px-4 py-2">
        {/* Search input — the table says whether it offers one. */}
        {searchable && (
          <div className="relative w-[220px]">
            <svg
              className="text-muted-foreground icon-sm pointer-events-none absolute top-1/2 left-2.5 -translate-y-1/2"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth={2}
            >
              <circle cx="11" cy="11" r="8" />
              <path d="m21 21-4.35-4.35" />
            </svg>
            <input
              type="text"
              value={searchInput}
              onChange={(e) => setSearchInput(e.target.value)}
              placeholder={_searchPlaceholder ?? t("middag.ui.table.search_placeholder")}
              className="border-border bg-popover text-foreground placeholder:text-muted-foreground focus:border-primary focus:ring-primary/20 rounded-small type-body-sm h-[30px] w-full border pr-3 pl-8 transition-[border-color,box-shadow] outline-none focus:ring-2"
            />
          </div>
        )}

        {/* Applied filter chips (enterprise label:value style) */}
        {Object.entries(activeFilters).map(([key, value]) => {
          const filter = filters?.find((f) => f.key === key);
          const displayValue = Array.isArray(value) ? value.join(", ") : value;
          const optionLabel =
            filter?.options?.find((o) => o.value === displayValue)?.label ?? displayValue;
          return (
            <span
              key={key}
              className="border-border bg-popover rounded-small type-body-sm inline-flex h-[30px] items-center gap-1 border py-0.5 pr-1.5 pl-3 font-medium transition-colors"
            >
              <span className="text-muted-foreground">{filter?.label ?? key}:</span>
              <span className="text-foreground font-medium">{optionLabel}</span>
              <button
                type="button"
                onClick={() => handleFilterRemove(key)}
                aria-label={t("middag.ui.table.remove_filter", { label: filter?.label ?? key })}
                className="text-muted-foreground hover:text-foreground type-body ml-0.5 cursor-pointer leading-none opacity-60 hover:opacity-100"
              >
                {"\u00D7"}
              </button>
            </span>
          );
        })}

        {/* Filter trigger (dashed add button) */}
        {filters && filters.length > 0 && (
          <FilterBar
            filters={filters}
            applied={appliedFilters}
            onApply={handleFilterApply}
            onRemove={handleFilterRemove}
            onClearAll={handleFilterClearAll}
            hideChips
          />
        )}

        <div className="flex-1" />

        {/* Results count */}
        <span className="text-muted-foreground type-body-sm font-medium tabular-nums">
          {t("middag.ui.table.record", { count: recordCount })}
        </span>

        {/* Density toggle */}
        <DensityToggle value={density} onChange={setDensity} />

        {/* Column visibility */}
        {(() => {
          const hideableColumns = table.getAllColumns().filter((c) => c.getCanHide());
          if (hideableColumns.length === 0) return null;
          return (
            <DropdownMenu>
              <DropdownMenuTrigger asChild>
                <button
                  type="button"
                  className="border-border text-muted-foreground hover:text-foreground hover:border-muted-foreground rounded-small inline-flex h-[30px] w-[30px] items-center justify-center border transition-colors"
                  title={t("middag.ui.table.columns")}
                  aria-label={t("middag.ui.table.columns")}
                >
                  <HugeiconsIcon icon={SlidersHorizontalIcon} strokeWidth={2} className="icon-sm" />
                </button>
              </DropdownMenuTrigger>
              <DropdownMenuContent align="end" className="w-48">
                <DropdownMenuLabel>{t("middag.ui.table.columns")}</DropdownMenuLabel>
                <DropdownMenuSeparator />
                {hideableColumns.map((c) => (
                  <DropdownMenuCheckboxItem
                    key={c.id}
                    checked={c.getIsVisible()}
                    // In a clickable table the last data column stays: it holds the
                    // control that opens the row.
                    disabled={
                      !!onRowClick && c.id === openColumnId && visibleDataColumns.length === 1
                    }
                    onSelect={(e) => e.preventDefault()}
                    onCheckedChange={(value) => c.toggleVisibility(!!value)}
                  >
                    {(c.columnDef.meta as { headerTitle?: string } | undefined)?.headerTitle ??
                      c.id}
                  </DropdownMenuCheckboxItem>
                ))}
              </DropdownMenuContent>
            </DropdownMenu>
          );
        })()}

        {/*
          Save as view — rendered only when the consumer wired a handler. It used
          to render unconditionally with no `onClick` at all: a button carrying a
          title and an aria-label, promising an action it never performed.

          `savedView` fills the star so the control reports state instead of only
          accepting a click, and `aria-pressed` says the same thing to a screen
          reader.
        */}
        {onSaveView && (
          <button
            type="button"
            onClick={onSaveView}
            aria-pressed={savedView}
            className={cn(
              "rounded-small inline-flex h-[30px] w-[30px] items-center justify-center border transition-colors",
              savedView
                ? "border-primary text-primary"
                : "border-border text-muted-foreground hover:text-foreground hover:border-muted-foreground",
            )}
            title={saveViewLabel ?? t("middag.ui.table.save_view")}
            aria-label={saveViewLabel ?? t("middag.ui.table.save_view")}
          >
            <svg
              viewBox="0 0 24 24"
              fill={savedView ? "currentColor" : "none"}
              stroke="currentColor"
              strokeWidth={2}
              className="icon-sm"
            >
              <polygon points="12 2 15.09 8.26 22 9.27 17 14.14 18.18 21.02 12 17.77 5.82 21.02 7 14.14 2 9.27 8.91 8.26 12 2" />
            </svg>
          </button>
        )}
      </div>

      {/* Load announcement: the skeleton is visual only, so a status region (in
          the page from the start, so screen readers watch it) says when rows load. */}
      <span role="status" className="sr-only">
        {isLoading ? t("middag.ui.loading") : ""}
      </span>

      {/* Table or Empty State */}
      {isEmpty ? (
        <EmptyPlaceholder
          variant="no_results"
          icon={emptyStateIcon}
          title={emptyStateTitle}
          description={emptyStateDescription}
          cta={emptyStateCTA}
        />
      ) : isMobile ? (
        <MobileCardView
          rows={rows}
          columns={columns}
          rowKey={getKey}
          rowActions={rowActions}
          rowSelection={rowSelection}
          onToggleRow={(key) => {
            setRowSelection((prev) => ({
              ...prev,
              [key]: !prev[key],
            }));
          }}
          hasBulkActions={!!hasBulkActions}
          onRowClick={onRowClick}
          rowHref={rowHref}
          t={t}
        />
      ) : (
        <div
          className="overflow-auto"
          role="region"
          aria-label={t("middag.ui.table.scroll_region")}
          tabIndex={0}
          aria-busy={isLoading || undefined}
        >
          <table className="w-full border-collapse">
            <thead>
              {table.getHeaderGroups().map((headerGroup) => (
                <tr key={headerGroup.id}>
                  {headerGroup.headers.map((header) => (
                    <th
                      key={header.id}
                      scope="col"
                      className="text-muted-foreground type-body-sm h-8 px-4 text-left font-medium"
                      style={{
                        ...(header.getSize() !== 150 ? { width: header.getSize() } : {}),
                        maxWidth: columnMaxWidth(header.column.id),
                      }}
                      aria-sort={
                        header.column.getCanSort()
                          ? header.column.getIsSorted() === "asc"
                            ? "ascending"
                            : header.column.getIsSorted() === "desc"
                              ? "descending"
                              : "none"
                          : undefined
                      }
                    >
                      {header.isPlaceholder ? null : (
                        <CellContent
                          draw={header.column.columnDef.header}
                          context={header.getContext()}
                        />
                      )}
                    </th>
                  ))}
                </tr>
              ))}
            </thead>
            <tbody>
              {isLoading
                ? Array.from({ length: skeletonRowCount }, (_, i) => (
                    <tr key={`skeleton-${i}`}>
                      {table.getAllColumns().map((col) => (
                        <td
                          key={col.id}
                          className="border-border/50 border-b px-4"
                          style={{ height: DENSITY_HEIGHTS[density] }}
                        >
                          <Skeleton
                            className={cn(
                              "h-4",
                              SKELETON_WIDTHS[
                                table.getAllColumns().indexOf(col) % SKELETON_WIDTHS.length
                              ],
                            )}
                          />
                        </td>
                      ))}
                    </tr>
                  ))
                : table.getRowModel().rows.map((row) => {
                    const href = rowHref?.(row.original);
                    const open = rowOpener(onRowClick, rowHref, href);
                    return (
                      <tr
                        key={row.id}
                        data-testid={rowTestId(row.id)}
                        className={cn(
                          "group/row duration-fast transition-[background]",
                          "hover:bg-sidebar-hover",
                          open &&
                            "has-[[data-slot=row-open]:focus-visible]:outline-ring cursor-pointer has-[[data-slot=row-open]:focus-visible]:outline-2 has-[[data-slot=row-open]:focus-visible]:-outline-offset-2",
                          row.getIsSelected() && "bg-info-subtle",
                        )}
                        data-state={row.getIsSelected() ? "selected" : undefined}
                        // The click is for the mouse. The row takes no focus: the
                        // keyboard opens it by the control in its first cell.
                        onClick={open ? () => open(row.original) : undefined}
                      >
                        {row.getVisibleCells().map((cell) => (
                          <td
                            key={cell.id}
                            className={cn(
                              "border-border/50 type-body relative truncate overflow-hidden border-b px-4 align-middle whitespace-nowrap",
                              // Room for the control that opens the row, always there:
                              // nothing moves or is cut when it takes the focus.
                              onRowClick && cell.column.id === openColumnId && "pr-8",
                            )}
                            onMouseEnter={
                              onRowClick && cell.column.id === openColumnId
                                ? undefined
                                : titleWhenCut
                            }
                            style={{
                              height: DENSITY_HEIGHTS[density],
                              // The cap belongs to the column, not to the text. Held on
                              // the cell, it bounds how wide the column can grow; held on
                              // the text, the column still took its share of any surplus
                              // width and the clipped value sat short of the next column
                              // — 170px of dead space at 1920.
                              maxWidth: columnMaxWidth(cell.column.id),
                            }}
                          >
                            {onRowClick && cell.column.id === openColumnId ? (
                              <>
                                <div
                                  id={`${tableId}-name-${row.index}`}
                                  onMouseEnter={titleWhenCut}
                                >
                                  <CellContent
                                    draw={cell.column.columnDef.cell}
                                    context={cell.getContext()}
                                  />
                                </div>
                                {open && (
                                  <RowOpenControl
                                    row={row.original}
                                    href={href}
                                    nameId={`${tableId}-name-${row.index}`}
                                    onOpen={open}
                                    inCell
                                  />
                                )}
                              </>
                            ) : (
                              <CellContent
                                draw={cell.column.columnDef.cell}
                                context={cell.getContext()}
                              />
                            )}
                          </td>
                        ))}
                      </tr>
                    );
                  })}
            </tbody>
          </table>
        </div>
      )}

      {/* Pagination */}
      {showPagination && !isEmpty && (
        <div className="border-border flex items-center justify-between border-t px-4 py-2">
          <span className="text-muted-foreground type-body-sm tabular-nums">
            {paginationFrom} - {paginationTo} {t("middag.ui.table.pagination_of")} {recordCount}
          </span>
          <div className="flex items-center gap-2">
            <select
              value={pageSize}
              aria-label={t("middag.ui.table.pagination_rows_per_page")}
              onChange={(e) => {
                if (clientSide) {
                  table.setPageSize(Number(e.target.value));
                } else {
                  emitParamChange({ perPage: Number(e.target.value), page: 0 });
                }
              }}
              className="border-border text-muted-foreground rounded-small type-body-sm h-7 border bg-transparent px-1.5"
            >
              {pageSizes.map((size) => (
                <option key={size} value={size}>
                  {size} {t("middag.ui.table.pagination_per_page")}
                </option>
              ))}
            </select>
            <div className="flex gap-1">
              <Button
                variant="outline"
                size="icon-xs"
                disabled={pageIndex === 0}
                onClick={() =>
                  clientSide ? table.previousPage() : emitParamChange({ page: pageIndex - 1 })
                }
                aria-label={t("middag.ui.table.previous_page")}
              >
                &lsaquo;
              </Button>
              <span className="text-muted-foreground type-body-sm flex items-center px-1.5 tabular-nums">
                {pageIndex + 1} / {pageCount}
              </span>
              <Button
                variant="outline"
                size="icon-xs"
                disabled={pageIndex >= pageCount - 1}
                onClick={() =>
                  clientSide ? table.nextPage() : emitParamChange({ page: pageIndex + 1 })
                }
                aria-label={t("middag.ui.table.next_page")}
              >
                &rsaquo;
              </Button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
