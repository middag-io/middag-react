/**
 * DenseTableBlock — contract-driven data table with sort, filter, pagination.
 *
 * Maps BlockDescriptor<DenseTableBlockData> to DataTable partial props.
 * Server interactions use partial reloads.
 */

import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactElement,
  type ReactNode,
} from "react";

import { useEditablePanel } from "@/base/context/EditablePanelContext";
import { useInspector } from "@/base/context/InspectorContext";
import { usePolling } from "@/base/hooks/usePolling";
import { ConfirmationDialog } from "@/base/partials/ConfirmationDialog";
import { ContentDialog } from "@/base/partials/ContentDialog";
import { DataTable } from "@/base/partials/DataTable";
import type { DataTableParamChange } from "@/base/partials/DataTable/types";
import { formatColumnValue, isColumnFormat } from "@/base/utils/column-format";
import { evaluateCondition } from "@/base/utils/conditions";
import { interpolate } from "@/base/utils/interpolate";
import { knownValue, mapOrUndefined, normalizeFilters, normalizeRows } from "@/base/utils/php-wire";
import {
  readTableSearch,
  tableHref,
  type TableFilterValue,
  type TableQueryState,
} from "@/base/utils/table-query";
import type { ActionConfirmation, DenseTableBlockData } from "@/contracts/block-data";
import type { ActionTarget } from "@/contracts/generated";
import type { BlockDescriptor } from "@/contracts/page-contract";
import { usePageLinks } from "@/engine/PageLinks";
import { useCapabilityCheck } from "@/engine/providers/auth";
import type { BlockProps } from "@/engine/registries";
import { renderLabel, translateOptions } from "@/i18n/render-label";
import { useTranslation } from "@/i18n/useTranslation";
import { allowedByCapability } from "@/lib/actions/capability";
import { panelRecordOf, panelSourceForRow } from "@/lib/actions/panel-record";
import {
  resolveActionTarget,
  type ResolvedActionTarget,
} from "@/lib/actions/resolve-action-target";
import { warnUnsupportedActionTarget } from "@/lib/actions/unsupported-target";
import { router } from "@/lib/transport";

/**
 * Debounced search writes closer together than this replace the history entry
 * of the previous one, so typing a word adds one entry rather than one per
 * pause between keys.
 */
const SEARCH_HISTORY_WINDOW_MS = 1500;

function sameFilters(
  a: Record<string, TableFilterValue>,
  b: Record<string, TableFilterValue>,
): boolean {
  const norm = (f: Record<string, TableFilterValue>) =>
    JSON.stringify(
      Object.entries(f)
        .filter(([, v]) => (Array.isArray(v) ? v.length > 0 : v !== ""))
        .map(([k, v]) => [k, Array.isArray(v) ? v : [v], Array.isArray(v)])
        .sort(([x], [y]) => String(x).localeCompare(String(y))),
    );
  return norm(a) === norm(b);
}

/** A cell value as plain text, as the table's default text cell draws it. */
function plainText(value: unknown): ReactNode {
  if (value == null || value === "") {
    return <span className="text-muted-foreground">&mdash;</span>;
  }
  return String(value);
}

/** Row action variants the table draws; any other value falls back to the icon. */
const ROW_ACTION_VARIANTS = ["icon", "button"] as const;

/**
 * Whether the target needs a URL to do anything. `panel` and `modal` carry
 * content, not a destination, so an empty url is correct for them.
 */
function needsHref(kind: ResolvedActionTarget["kind"]): boolean {
  return kind === "link" || kind === "request";
}

/** The modal variant of the action target: the only one that carries a body. */
type ModalActionTarget = Extract<ActionTarget, { kind: "modal" }>;

export function DenseTableBlock({ block }: BlockProps<DenseTableBlockData>): ReactElement {
  const { t, locale } = useTranslation();
  const can = useCapabilityCheck();
  const [modalTarget, setModalTarget] = useState<ModalActionTarget | null>(null);
  const { data, key, meta } = block;
  // PHP sends an empty map as `[]`: normalise rows and filters once, here.
  const rows = useMemo(() => normalizeRows(data.rows), [data.rows]);
  const filters = useMemo(() => normalizeFilters(data.filters), [data.filters]);
  const availableFilters = useMemo(
    () =>
      filters?.available?.map((filter) => ({
        ...filter,
        label: renderLabel(filter.label, t),
        options: translateOptions(filter.options, t),
      })),
    [filters?.available, t],
  );
  const isLoading = meta?.loading === true;
  const clientSide = (meta as Record<string, unknown> | undefined)?.clientSide === true;
  const rowKeyField = (meta?.rowKey as string) ?? "id";
  // Server-mode reloads ask for this page prop only. Pages ship blocks inside
  // the single `contract` prop, so that is the default; the block key is not a
  // page prop and asking for it reloaded nothing.
  const reloadKey = (meta?.partialReloadKey as string | undefined) ?? "contract";
  // A row or bulk action's response also carries the flash and the
  // validation errors its handler queued: a partial reload of `reloadKey`
  // alone drops the shared props, and the toast would never show (#218).
  const actionReloadKeys = useMemo(() => [reloadKey, "flash", "errors"], [reloadKey]);
  // The search box shows `<key>[search]` from the URL. The contract does not
  // echo the search, so the URL is where it survives a reload; a client-side
  // table reads it once on load, so a deep link can open it filtered.
  const [urlSearch, setUrlSearch] = useState(() =>
    typeof window !== "undefined" ? readTableSearch(window.location.search, key) : "",
  );

  // Server mode re-reads the URL when it changes under the table: back and
  // forward, or a visit that lands on this same page. The box then
  // never shows a search the table no longer applies.
  useEffect(() => {
    if (clientSide || typeof window === "undefined") return;
    const reread = () => setUrlSearch(readTableSearch(window.location.search, key));
    window.addEventListener("popstate", reread);
    const stopNavigate = router.on("navigate", reread);
    return () => {
      window.removeEventListener("popstate", reread);
      stopNavigate();
    };
  }, [clientSide, key]);

  const { select, selectedId, enabled: inspectorEnabled } = useInspector();
  const { open: openPanel, enabled: panelEnabled } = useEditablePanel();

  usePolling(block.poll);
  const links = usePageLinks();

  // Confirmation dialog state
  const [confirmDialog, setConfirmDialog] = useState<{
    open: boolean;
    confirmation: ActionConfirmation;
    row: Record<string, unknown>;
    href?: string;
    method?: string;
    isNavigation?: boolean;
    waiting: boolean;
    /** Request body for bulk actions (e.g. { ids }); row actions leave this unset. */
    payload?: Record<string, unknown>;
  } | null>(null);

  // Auto-close waitForPolling dialog when polling stops
  const pollingEnabled = (block.poll?.intervalMs ?? 0) > 0;
  const prevPollingRef = useRef(pollingEnabled);
  useEffect(() => {
    if (prevPollingRef.current && !pollingEnabled && confirmDialog?.waiting) {
      setConfirmDialog(null);
    }
    prevPollingRef.current = pollingEnabled;
  }, [pollingEnabled, confirmDialog?.waiting]);

  // A row that does not carry the field the template names interpolates to "",
  // and visiting "" reloads the page the reader is already on: no address then.
  const rowHref = useCallback(
    (row: Record<string, unknown>) => {
      const href = data.rowHref ? interpolate(data.rowHref, row) : undefined;
      return links.placeOf(href) ? href : undefined;
    },
    [data.rowHref, links],
  );

  const handleRowClick = useCallback(
    (row: Record<string, unknown>) => {
      if (inspectorEnabled) {
        const id = row.id ?? row[rowKeyField];
        if (id != null) select(id as string | number);
        return;
      }
      links.open(rowHref(row));
    },
    [inspectorEnabled, rowKeyField, select, rowHref, links],
  );

  // Auto-select first row once, when the inspector is enabled and the page
  // first loads. Gated on a ref rather than `selectedId == null` — closing
  // the drawer also sets selectedId back to null, and re-running on that
  // would immediately re-select the first row, making the drawer's close
  // button appear to do nothing.
  const hasAutoSelectedRef = useRef(false);
  useEffect(() => {
    if (!hasAutoSelectedRef.current && inspectorEnabled && rows.length > 0) {
      hasAutoSelectedRef.current = true;
      const firstRow = rows[0];
      const id = firstRow.id ?? firstRow[rowKeyField];
      if (id != null) select(id as string | number);
    }
  }, [inspectorEnabled, rows, rowKeyField, select]);

  // When the last write was a search, and when: a debounced search within the
  // window replaces that entry instead of adding one.
  const lastSearchWriteRef = useRef<number | null>(null);

  const handleParamChange = useCallback(
    (params: DataTableParamChange) => {
      const appliedFilters: Record<string, TableFilterValue> = filters?.applied ?? {};
      // What the table shows now: the contract's echo, and the URL's search.
      const current = {
        page: data.pagination?.page ?? 1,
        perPage: data.pagination?.perPage,
        sort: data.sort?.column ?? undefined,
        direction: data.sort?.column ? (data.sort.direction ?? "asc") : undefined,
        search: urlSearch,
        filters: appliedFilters,
      };
      // DataTable speaks a 0-based pageIndex; the block contract is 1-based.
      const next: TableQueryState & { page: number; search: string } = {
        page: params.page !== undefined ? params.page + 1 : current.page,
        // UI-004 wants per_page on every request. A contract with no pagination
        // block leaves both the toolbar and the echo without a page size, and
        // the fallback the issue names is the one the user is looking at: the
        // rows on screen. Sending nothing made the server guess instead.
        perPage: params.perPage ?? current.perPage ?? (rows.length || undefined),
        sort: params.sort === undefined ? current.sort : params.sort ? params.sort.key : undefined,
        direction:
          params.sort === undefined
            ? current.direction
            : params.sort
              ? params.sort.direction
              : undefined,
        search: params.search ?? current.search,
        filters: params.filters ?? current.filters,
      };

      const sortChanged = next.sort !== current.sort || next.direction !== current.direction;
      const searchChanged = next.search !== current.search;
      const filtersChanged = !sameFilters(next.filters, current.filters);
      const perPageChanged = next.perPage !== current.perPage;
      // Any change but the page itself starts over on page 1.
      if (sortChanged || searchChanged || filtersChanged || perPageChanged) next.page = 1;
      const pageChanged = next.page !== current.page;
      if (!sortChanged && !searchChanged && !filtersChanged && !perPageChanged && !pageChanged) {
        // The toolbar echoing the state it already shows (e.g. the box after
        // a back navigation re-read the URL): nothing to write.
        return;
      }

      const now = Date.now();
      const searchOnly = searchChanged && !sortChanged && !filtersChanged && !perPageChanged;
      const replace =
        searchOnly &&
        lastSearchWriteRef.current !== null &&
        now - lastSearchWriteRef.current < SEARCH_HISTORY_WINDOW_MS;
      // A non-search change closes the window straight away. A search write
      // only opens one once it COMMITS: the transport cancels the visit in flight
      // when the next one starts, and replacing on the strength of a push that
      // was cancelled overwrites the state from before the search instead —
      // back stops returning to the unsearched table, one entry lost.
      if (!searchOnly) lastSearchWriteRef.current = null;
      setUrlSearch(next.search);

      // The href carries the whole query: the page's own params verbatim and
      // the table's full state under its key, no data to merge.
      router.visit(tableHref(window.location, key, next), {
        method: "get",
        preserveState: true,
        preserveScroll: true,
        only: [reloadKey],
        ...(replace ? { replace: true } : {}),
        onSuccess: () => {
          if (searchOnly) lastSearchWriteRef.current = Date.now();
        },
        onCancel: () => {
          if (searchOnly && !replace) lastSearchWriteRef.current = null;
          // UI-004: the box never shows a value the table no longer applies.
          // The optimistic setUrlSearch above is what keeps typing responsive;
          // when the request does not land, the URL is the truth and the box
          // goes back to it, rather than reading a search that is not in
          // effect over rows that were never filtered.
          setUrlSearch(readTableSearch(window.location.search, key));
        },
        onError: () => {
          setUrlSearch(readTableSearch(window.location.search, key));
        },
      });
    },
    [key, reloadKey, filters?.applied, data.pagination, data.sort, urlSearch, rows.length],
  );

  // The toolbar's star. The action comes from the contract already carrying the
  // current view in its target, so the block does not have to know what a view
  // is — it resolves the target the same way every other action here does.
  const handleSaveView = useCallback(() => {
    const action = data.saveViewAction;
    if (!action) return;
    const target = resolveActionTarget(action);

    // `panel` and `modal` carry no destination, and the save-view star is not a
    // place to open either: it saves the current view. Without this guard both
    // fell through to a request on the empty url, which reloads the page and
    // reads as "the click did nothing".
    if (target.kind === "modal") {
      setModalTarget(action.target as ModalActionTarget);
      return;
    }
    if (target.kind === "panel" || !links.placeOf(target.url)) {
      warnUnsupportedActionTarget(target, {
        actionId: action.id,
        surface: "a table save-view action",
        requestedKind: action.target?.kind,
        why:
          target.kind === "panel"
            ? "saving a view is not about a record, and the editable panel is"
            : undefined,
      });
      return;
    }

    if (target.kind === "link") {
      links.open(target.url, { preserveState: true, preserveScroll: true });
      return;
    }
    router.visit(target.url, {
      method: target.method as "post" | "put" | "patch" | "delete",
      preserveState: true,
      preserveScroll: true,
    });
  }, [data.saveViewAction, links]);

  const handleBulkAction = useCallback(
    (actionId: string, selectedKeys: string[]) => {
      const action = data.bulkActions?.find((a) => a.id === actionId);
      if (!action) return;
      const target = resolveActionTarget(action);

      // A bulk action is about the selected keys, which travel in the body, so
      // there is always a URL to send them to — unless the target carries none.
      // `modal` opens its own body; `panel` cannot, because a panel is about
      // one record and a selection is many. Both used to fall through to a
      // request on the empty url, reloading the page.
      if (target.kind === "modal") {
        setModalTarget(action.target as ModalActionTarget);
        return;
      }
      if (target.kind === "panel" || !links.placeOf(target.url)) {
        warnUnsupportedActionTarget(target, {
          actionId: action.id,
          surface: "a table bulk action",
          requestedKind: action.target?.kind,
          why:
            target.kind === "panel"
              ? "the editable panel is about one record, and a bulk action is about the selection"
              : undefined,
        });
        return;
      }

      const method = (target.kind === "link" ? "post" : target.method) as
        | "post"
        | "put"
        | "patch"
        | "delete";

      // Route through the confirmation dialog when the bulk action declares one
      // — symmetry with row actions. Destructive bulk ops must not fire silently.
      if (action.confirmation) {
        setConfirmDialog({
          open: true,
          confirmation: action.confirmation,
          row: { count: selectedKeys.length },
          href: target.url,
          method,
          isNavigation: false,
          waiting: false,
          payload: { ids: selectedKeys },
        });
        return;
      }

      // `router.delete` takes no body, and the selection is in the body.
      router.visit(target.url, {
        method,
        data: { ids: selectedKeys },
        preserveState: true,
        only: actionReloadKeys,
      });
    },
    [actionReloadKeys, data.bulkActions, links],
  );

  // Map block columns to DataTable columns
  const columns = data.columns.map((col) => ({
    key: col.key,
    label: renderLabel(col.label, t),
    type:
      col.variant === "badge"
        ? ("status" as const)
        : // eslint-disable-next-line @typescript-eslint/no-explicit-any -- column variant passthrough
          ((col.variant as any) ?? ("text" as const)),
    timestampFormat: col.timestampFormat,
    sortable: col.sortable,
    searchable: col.searchable,
    minWidth: col.minWidth,
    maxWidth: col.maxWidth,
    statusMap: mapOrUndefined(col.statusMap),
    href: col.href,
    entityType: col.entity?.type,
    entityIdField: col.entity?.id,
    // `format` + `formatOptions` (number, currency, date, datetime, time),
    // only for a plain text column: a variant or a timestampFormat wins. A
    // value the format cannot read, or unknown options, render as plain text.
    render:
      (col.variant === undefined || col.variant === "text") &&
      col.timestampFormat === undefined &&
      isColumnFormat(col.format)
        ? (value: unknown) =>
            formatColumnValue(value, col.format, col.formatOptions, locale) ?? plainText(value)
        : undefined,
  }));

  // Map sort
  const sort = data.sort?.column
    ? {
        key: data.sort.column,
        direction: data.sort.direction ?? ("asc" as const),
      }
    : undefined;

  // Map row actions with condition evaluation and confirmation support
  // The host gates an action the user may not run; the server still refuses it.
  const bulkActions = allowedByCapability(data.bulkActions, can);
  const rowActions = allowedByCapability(data.rowActions, can).map((action) => {
    const target = resolveActionTarget(action);
    return {
      id: action.id,
      label: renderLabel(action.label, t),
      icon: action.icon,
      // Passed as sent: DataTable picks the variant (role colors, link) and
      // styles an unknown intent as destructive.
      intent: action.intent,
      variant: knownValue(action.variant, ROW_ACTION_VARIANTS),
      onAction: (row: Record<string, unknown>) => {
        const resolvedHref = interpolate(target.url, row);

        // The action is already disabled for this row; this is the second lock,
        // for a table renderer that draws the control anyway. Navigating to ""
        // reloads the current page, which reads as "the click did nothing".
        if (needsHref(target.kind) && !links.placeOf(resolvedHref)) return;

        // Editable panel: open the side drawer for this row (data resolved from
        // the page-level `editablePanel` config). No navigation, no confirmation.
        // Nowhere to navigate: the body travels on the target and opens here.
        if (target.kind === "modal") {
          setModalTarget(action.target as ModalActionTarget);
          return;
        }

        if (target.kind === "panel") {
          // No provider on the page: nothing can open, and a click that does
          // nothing without a word reads as a broken server.
          if (!panelEnabled) {
            warnUnsupportedActionTarget(target, {
              actionId: action.id,
              surface: "a table row action",
              requestedKind: action.target?.kind,
            });
            return;
          }
          openPanel(panelRecordOf(target, row[rowKeyField]), {
            size: target.size,
            source: panelSourceForRow(target.source, row),
          });
          return;
        }

        if (action.confirmation) {
          setConfirmDialog({
            open: true,
            confirmation: action.confirmation,
            row,
            href: resolvedHref,
            method: target.method,
            isNavigation: target.kind === "link",
            waiting: false,
          });
          return;
        }

        // Execute directly (no confirmation)
        if (target.kind === "link") {
          links.open(resolvedHref, { newTab: target.external });
        } else if (target.method === "delete") {
          router.delete(resolvedHref, {
            preserveState: true,
            only: actionReloadKeys,
          });
        } else {
          const method = target.method as "post" | "put" | "patch";
          router[method](resolvedHref, {} as never, {
            preserveState: true,
            only: actionReloadKeys,
          });
        }
      },
      hidden: (row: Record<string, unknown>) => {
        if (action.visibleWhen) {
          return !evaluateCondition(action.visibleWhen, row);
        }
        return false;
      },
      disabled: (row: Record<string, unknown>) => {
        if (action.loadingWhen && evaluateCondition(action.loadingWhen, row)) return true;
        if (action.disabledWhen && evaluateCondition(action.disabledWhen, row)) return true;
        // The host resolves a route to a URL per row, so a row whose URL field
        // is missing, or not one that the page allows, has nowhere to send the reader: draw the action dead
        // rather than let the click resolve to "".
        if (needsHref(target.kind) && !links.placeOf(interpolate(target.url, row))) return true;
        return false;
      },
      loading: (row: Record<string, unknown>) => {
        if (action.loadingWhen) return evaluateCondition(action.loadingWhen, row);
        return false;
      },
      disabledReason: (row: Record<string, unknown>) => {
        if (action.disabledReasonField)
          return String(row[action.disabledReasonField] ?? "") || undefined;
        return undefined;
      },
    };
  });

  // Confirmation dialog handlers
  const handleConfirm = useCallback(() => {
    if (!confirmDialog) return;
    const { href, method, isNavigation, confirmation, payload } = confirmDialog;

    if (confirmation.waitForPolling) {
      setConfirmDialog((prev) => (prev ? { ...prev, waiting: true } : null));
    } else {
      setConfirmDialog(null);
    }

    if (href) {
      if (isNavigation) {
        links.open(href);
      } else if (method === "delete") {
        // payload carries the bulk { ids } body, if any; row deletes have none.
        router.delete(href, {
          ...(payload ? { data: payload as never } : {}),
          preserveState: true,
          only: actionReloadKeys,
        });
      } else {
        const reqMethod = (method ?? "post") as "post" | "put" | "patch";
        router[reqMethod](href, (payload ?? {}) as never, {
          preserveState: true,
          only: actionReloadKeys,
        });
      }
    }
  }, [confirmDialog, actionReloadKeys, links]);

  const handleCloseConfirm = useCallback(() => {
    setConfirmDialog(null);
  }, []);

  return (
    <>
      <DataTable
        columns={columns}
        rows={rows}
        rowKey={rowKeyField}
        pagination={
          data.pagination
            ? {
                ...data.pagination,
                page: Math.max(0, data.pagination.page - 1),
              }
            : undefined
        }
        sort={sort}
        filters={availableFilters}
        appliedFilters={filters?.applied}
        rowActions={rowActions}
        actionsAlwaysVisible={meta?.actionsAlwaysVisible === true}
        bulkActions={bulkActions}
        onRowClick={inspectorEnabled || data.rowHref ? handleRowClick : undefined}
        rowHref={!inspectorEnabled && data.rowHref ? rowHref : undefined}
        selectedRowKey={inspectorEnabled && selectedId ? String(selectedId) : undefined}
        isLoading={isLoading}
        // The table says whether it offers a search box; no options means it does.
        searchable={data.options?.searchable ?? true}
        searchValue={urlSearch}
        searchPlaceholder={renderLabel(data.searchPlaceholder, t) || undefined}
        emptyStateIcon={data.emptyState?.icon}
        emptyStateTitle={renderLabel(data.emptyState?.title, t) || undefined}
        emptyStateDescription={renderLabel(data.emptyState?.description, t) || undefined}
        emptyStateCTA={
          data.emptyState?.cta
            ? {
                label: renderLabel(data.emptyState.cta.label, t),
                href: data.emptyState.cta.href,
              }
            : undefined
        }
        onParamChange={clientSide ? undefined : handleParamChange}
        onBulkAction={handleBulkAction}
        onSaveView={data.saveViewAction ? handleSaveView : undefined}
        savedView={data.saveViewActive ?? false}
        saveViewLabel={
          data.saveViewAction ? renderLabel(data.saveViewAction.label, t) || undefined : undefined
        }
        remember={block.remember ?? false}
        rememberKey={key}
        clientSide={clientSide}
      />
      {confirmDialog && (
        <ConfirmationDialog
          open={confirmDialog.open}
          onClose={handleCloseConfirm}
          onConfirm={handleConfirm}
          title={renderLabel(confirmDialog.confirmation.title, t)}
          message={interpolate(
            renderLabel(confirmDialog.confirmation.message, t),
            confirmDialog.row,
          )}
          intent={confirmDialog.confirmation.intent}
          confirmLabel={renderLabel(confirmDialog.confirmation.confirmLabel, t) || undefined}
          cancelLabel={renderLabel(confirmDialog.confirmation.cancelLabel, t) || undefined}
          waiting={confirmDialog.waiting}
          waitingMessage={confirmDialog.confirmation.waitingMessage}
        />
      )}

      {modalTarget && (
        <ContentDialog
          open
          onClose={() => setModalTarget(null)}
          title={modalTarget.title ? renderLabel(modalTarget.title, t) : undefined}
          blocks={(modalTarget.blocks ?? []) as BlockDescriptor[]}
          size={modalTarget.size}
        />
      )}
    </>
  );
}
