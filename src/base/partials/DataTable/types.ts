/**
 * DataTable types — column definitions, pagination, sorting, filtering, and actions.
 */

import type { ReactNode } from "react";

import type { EmptyPlaceholderCTA } from "@/base/partials/EmptyPlaceholder";
import type { AppliedFilters, FilterDef } from "@/base/partials/FilterBar";
import type { TableOverrides } from "@/base/theme/theme-registry";
import type { Action, TimestampFormat, Tone } from "@/contracts/block-data";
import type { ActionIntent } from "@/contracts/generated";

// ---------------------------------------------------------------------------
// Column
// ---------------------------------------------------------------------------

export type DataTableCellType =
  | "text"
  | "status"
  | "boolean"
  | "timestamp"
  | "link"
  | "custom"
  | "rich_status"
  | "html"
  | "link_group"
  | "annotated"
  | "progress";

export interface DataTableColumn<TData> {
  /** Unique column key, must match a property of TData (or use `render` for computed). */
  key: string;
  /** Header label text. */
  label: string;
  /** Cell type — controls default rendering. Defaults to "text". */
  type?: DataTableCellType;
  /** Display format for type="timestamp" columns. Defaults to "relative". */
  timestampFormat?: TimestampFormat;
  /** Whether the column is sortable. Defaults to false. */
  sortable?: boolean;
  /**
   * Whether the search reads this column. When no column of the table says,
   * the search reads them all, which is what the table did before the key was
   * honoured.
   */
  searchable?: boolean;
  /** Whether the column can be hidden via column visibility. Defaults to true. */
  hideable?: boolean;
  /** Whether the column is visible by default. Defaults to true. */
  visible?: boolean;
  /** Fixed width in pixels. When omitted, column auto-sizes. */
  width?: number;
  /** Min width in pixels. */
  minWidth?: number;
  /** Max width in pixels. Longer content clips to one line with an ellipsis. */
  maxWidth?: number;
  /** URL pattern for link cells. Interpolated per row (e.g. "/organizations/{organizationId}"). */
  href?: string;
  /** Entity type for link resolution (from PageContract.entities map). */
  entityType?: string;
  /** Field name in row data containing the entity ID. */
  entityIdField?: string;
  /** Custom cell renderer. Overrides type-based rendering. */
  render?: (value: unknown, row: TData) => ReactNode;
  /** Status-to-tone mapping for type="status" columns. Maps a status string to a Tone. */
  statusMap?: Record<string, Tone>;
}

// ---------------------------------------------------------------------------
// Pagination
// ---------------------------------------------------------------------------

export interface DataTablePagination {
  /** Current page index (0-based). */
  page: number;
  /** Rows per page. */
  perPage: number;
  /** Total number of rows across all pages. */
  total: number;
  /** Available page size options. Defaults to [10, 25, 50, 100]. */
  pageSizes?: number[];
}

// ---------------------------------------------------------------------------
// Sorting
// ---------------------------------------------------------------------------

export interface DataTableSort {
  /** Column key being sorted. */
  key: string;
  /** Sort direction. */
  direction: "asc" | "desc";
}

// ---------------------------------------------------------------------------
// Filters (re-exports + DataTable-scoped aliases)
// ---------------------------------------------------------------------------

export type DataTableFilterOption = { value: string; label: string };

export type DataTableFilterDef = FilterDef;

export type DataTableAppliedFilters = AppliedFilters;

// ---------------------------------------------------------------------------
// Row actions
// ---------------------------------------------------------------------------

export interface DataTableRowAction<TData> {
  /** Unique action id. */
  id: string;
  /** Visible label. */
  label: string;
  /** Icon name (kebab-case, resolved via getIcon). */
  icon?: string;
  /**
   * Action intent. `default` (or none) is neutral; the action intents of the
   * contract pick the button variant (success, warning and info in role
   * colors), and an unknown intent is styled as destructive (fail safe).
   */
  intent?: "default" | ActionIntent;
  /** Display variant: 'icon' (default) or 'button' (text label visible). */
  variant?: "icon" | "button";
  /** Called when the action is triggered. */
  onAction: (row: TData) => void;
  /** Conditionally hide the action per row. */
  hidden?: (row: TData) => boolean;
  /** Conditionally disable the action per row. */
  disabled?: (row: TData) => boolean;
  /** Show loading spinner instead of icon per row. */
  loading?: (row: TData) => boolean;
  /** Return disabled reason text for tooltip per row. */
  disabledReason?: (row: TData) => string | undefined;
}

// ---------------------------------------------------------------------------
// Bulk actions (re-export alias)
// ---------------------------------------------------------------------------

export type DataTableBulkAction = Action;

// ---------------------------------------------------------------------------
// Param change callback
// ---------------------------------------------------------------------------

export interface DataTableParamChange {
  /**
   * 0-based page index, matching TanStack's `pageIndex` — not the 1-based `page`
   * of the block contract. Consumers that bridge to that contract must add 1.
   */
  page?: number;
  perPage?: number;
  sort?: DataTableSort | null;
  search?: string;
  filters?: DataTableAppliedFilters;
}

// ---------------------------------------------------------------------------
// DataTableProps
// ---------------------------------------------------------------------------

export interface DataTableProps<TData> {
  /** Column definitions. */
  columns: DataTableColumn<TData>[];
  /** Row data. */
  rows: TData[];
  /** Unique key extractor for each row. String property name or function. */
  rowKey: keyof TData | ((row: TData) => string);

  /** Server-driven pagination state. */
  pagination?: DataTablePagination;
  /** Current sort state. */
  sort?: DataTableSort;

  /** Available filter definitions. */
  filters?: DataTableFilterDef[];
  /** Currently applied filters. */
  appliedFilters?: DataTableAppliedFilters;

  /** Row-level actions (shown on hover by default). */
  rowActions?: DataTableRowAction<TData>[];
  /** When true, row actions are always visible instead of hover-only. */
  actionsAlwaysVisible?: boolean;
  /** Bulk actions for selected rows. */
  bulkActions?: DataTableBulkAction[];

  /** Whether data is currently loading. */
  isLoading?: boolean;

  /** Placeholder for the search input. */
  searchPlaceholder?: string;
  /** Whether the table offers a search box. Defaults to true. */
  searchable?: boolean;
  /** Initial search value (controlled externally). */
  searchValue?: string;

  /** Empty state: icon name (kebab-case). */
  emptyStateIcon?: string;
  /** Empty state: title text. */
  emptyStateTitle?: string;
  /** Empty state: description text. */
  emptyStateDescription?: string;
  /** Empty state: CTA button. */
  emptyStateCTA?: EmptyPlaceholderCTA;

  /** Callback when any table parameter changes (page, sort, search, filters). */
  onParamChange?: (params: DataTableParamChange) => void;
  /** Callback when a bulk action is triggered. Receives action id + selected row keys. */
  onBulkAction?: (actionId: string, selectedKeys: string[]) => void;

  /**
   * Callback for the "save as view" control. The control only renders when this
   * is supplied — a toolbar button that does nothing is worse than no button.
   */
  onSaveView?: () => void;
  /** Renders the "save as view" control in its active state. */
  savedView?: boolean;
  /**
   * Overrides the control's tooltip and accessible name. The consumer decides
   * what saving means here, so it also gets to say so — the built-in "Save as
   * view" would describe the wrong gesture on a page that toggles a favourite.
   */
  saveViewLabel?: string;

  /**
   * Callback when a row is clicked (e.g. to open inspector). The mouse clicks
   * anywhere on the row. For the keyboard and for screen readers, the first
   * cell also has an "Open" control, that appears when it takes the focus.
   */
  onRowClick?: (row: TData) => void;

  /**
   * Address that a click on the row opens, when there is one. The "Open"
   * control is then a link to it instead of a button. A row with no address opens
   * nothing: it has no control, does not look clickable, and a click on it does
   * not call `onRowClick`. Used together with `onRowClick`.
   */
  rowHref?: (row: TData) => string | undefined;
  /** Key of the currently selected row (for visual highlight). */
  selectedRowKey?: string;

  /**
   * The height of the rows until the person chooses another one. Without it, the
   * theme says.
   */
  density?: TableOverrides["density"];
  /** A background on every other row. Without it, the theme says. */
  stripedRows?: boolean;

  /**
   * Persist client-only view state (column visibility, density) across history
   * navigation. Driven by `BlockDescriptor.remember` from the backend.
   * When false (default), state is plain `useState` (lost on back/forward).
   */
  remember?: boolean;
  /** Stable, unique key scoping the remembered state (use `block.key`). */
  rememberKey?: string;
}
