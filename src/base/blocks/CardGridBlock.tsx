/**
 * CardGridBlock — contract-driven card grid with variant support.
 *
 * Renders rows as clickable cards in a responsive grid.
 * When an InspectorContext is available, clicking a card opens the inspector.
 *
 * Variants control visual layout:
 * - 'default': generic key-value card
 * - 'store': ecommerce store card with logo, stats, status badge
 * - 'connector': connector card with type icon and health indicator
 */

"use client";

import { useCallback, useId, useMemo, useState, type ReactElement } from "react";
import { HugeiconsIcon, type IconSvgElement } from "@hugeicons/react";

import { useEditablePanel } from "@/base/context/EditablePanelContext";
import { useInspector } from "@/base/context/InspectorContext";
import { useFocusAfterRemoval } from "@/base/hooks/useFocusAfterRemoval";
import { useMayStillRun } from "@/base/hooks/useMayStillRun";
import { ConfirmationDialog } from "@/base/partials/ConfirmationDialog";
import { ContentDialog } from "@/base/partials/ContentDialog";
import { RowOpenControl } from "@/base/partials/DataTable/row-open-control";
import { TruncatedText } from "@/base/partials/TruncatedText";
import { isDangerIntent } from "@/base/utils/action-intent";
import { actionStateOf } from "@/base/utils/action-state";
import { useHeadingLevel } from "@/base/utils/heading-level";
import { getIcon } from "@/base/utils/icons";
import { interpolate } from "@/base/utils/interpolate";
import { normalizeRows } from "@/base/utils/php-wire";
import { questionOf } from "@/base/utils/question-of";
import { toneStyle } from "@/base/utils/tone";
import type {
  ActionConfirmation,
  CardGridBlockData,
  CardGridColumnDef,
} from "@/contracts/block-data";
import type { ActionTarget } from "@/contracts/generated";
import type { BlockDescriptor } from "@/contracts/page-contract";
import { PageLink, usePageLinks } from "@/engine/PageLinks";
import { useCapabilityCheck } from "@/engine/providers/auth";
import type { BlockProps } from "@/engine/registries";
import { renderLabel } from "@/i18n/render-label";
import { useTranslation } from "@/i18n/useTranslation";
import { allowedByCapability } from "@/lib/actions/capability";
import { panelRecordOf } from "@/lib/actions/panel-record";
import { resolveActionTarget } from "@/lib/actions/resolve-action-target";
import { warnUnsupportedActionTarget } from "@/lib/actions/unsupported-target";
import { router } from "@/lib/transport";
import { cn } from "@/lib/utils";
import { Button } from "@/primitives/reui/button";
import { Spinner } from "@/primitives/reui/spinner";
import {
  Tooltip,
  TooltipContent,
  TooltipProvider,
  TooltipTrigger,
} from "@/primitives/reui/tooltip";

/** The modal variant of the action target: the only one that carries a body. */
type ModalActionTarget = Extract<ActionTarget, { kind: "modal" }>;

export function CardGridBlock({ block }: BlockProps<CardGridBlockData>): ReactElement {
  const Heading = `h${useHeadingLevel()}` as const;
  const { t } = useTranslation();
  const can = useCapabilityCheck();
  const [modalTarget, setModalTarget] = useState<ModalActionTarget | null>(null);
  const { open: openPanel, enabled: panelEnabled } = useEditablePanel();
  const { data } = block;
  // The host gates an action the user may not run; the server still refuses it.
  const visibleRowActions = allowedByCapability(data.rowActions, can);
  // PHP sends an empty row as `[]`: normalise the rows once, here.
  const rows = useMemo(() => normalizeRows(data.rows), [data.rows]);
  const { select, selectedId, enabled } = useInspector();
  const variant = data.variant ?? "default";
  const reloadKey = block.key;

  const [confirmDialog, setConfirmDialog] = useState<{
    open: boolean;
    confirmation: ActionConfirmation;
    actionId: string;
    row: Record<string, unknown>;
    href?: string;
    method?: string;
    isNavigation?: boolean;
  } | null>(null);

  const boxRef = useFocusAfterRemoval<HTMLDivElement>();
  const baseId = useId();
  const links = usePageLinks();
  const mayStillRun = useMayStillRun();

  const handleConfirm = useCallback(() => {
    if (!confirmDialog) return;
    const { href, method, isNavigation } = confirmDialog;
    setConfirmDialog(null);

    const { actionId, row: asked } = confirmDialog;
    const now = asked.id == null ? asked : rows.find(({ id }) => id === asked.id);
    if (
      !mayStillRun(
        visibleRowActions.find(({ id }) => id === actionId),
        now,
      )
    )
      return;

    if (!href) return;
    if (isNavigation) {
      links.open(href);
    } else if (method === "delete") {
      router.delete(href, { preserveState: true, only: [reloadKey] });
    } else {
      const reqMethod = (method ?? "post") as "post" | "put" | "patch";
      router[reqMethod](href, {} as never, { preserveState: true, only: [reloadKey] });
    }
  }, [confirmDialog, links, mayStillRun, reloadKey, rows, visibleRowActions]);

  const handleCloseConfirm = useCallback(() => setConfirmDialog(null), []);

  const runRowAction = useCallback(
    (
      action: NonNullable<CardGridBlockData["rowActions"]>[number],
      row: Record<string, unknown>,
    ) => {
      const target = resolveActionTarget(action);
      // The record is the one the target names, and otherwise the card's own
      // id; with neither, the panel opens as a fixed resource (UI-006).
      if (target.kind === "panel") {
        // No provider on the page: nothing can open, and silence would read as
        // a broken server.
        if (!panelEnabled) {
          warnUnsupportedActionTarget(target, {
            actionId: action.id,
            surface: "a card action",
            requestedKind: action.target?.kind,
          });
          return;
        }
        openPanel(panelRecordOf(target, row.id), { size: target.size, source: target.source });
        return;
      }

      // Nowhere to navigate: the body travels on the target and opens here.
      if (target.kind === "modal") {
        setModalTarget(action.target as ModalActionTarget);
        return;
      }
      const resolvedHref = interpolate(target.url, row);
      if (!links.placeOf(resolvedHref)) {
        warnUnsupportedActionTarget(target, {
          actionId: action.id,
          surface: "a card action",
          requestedKind: action.target?.kind,
        });
        return;
      }

      if (action.confirmation) {
        setConfirmDialog({
          open: true,
          confirmation: action.confirmation,
          actionId: action.id,
          row,
          href: resolvedHref,
          method: target.method,
          isNavigation: target.kind === "link",
        });
        return;
      }

      if (target.kind === "link") {
        links.open(resolvedHref, { newTab: target.external });
      } else if (target.method === "delete") {
        router.delete(resolvedHref, { preserveState: true, only: [reloadKey] });
      } else {
        const method = target.method as "post" | "put" | "patch";
        router[method](resolvedHref, {} as never, { preserveState: true, only: [reloadKey] });
      }
    },
    [reloadKey, links, openPanel, panelEnabled],
  );

  if (rows.length === 0 && data.emptyState) {
    return (
      <div className="rounded-medium flex flex-col items-center justify-center border border-dashed p-12 text-center">
        {data.emptyState.title && (
          <Heading className="type-heading-md">{renderLabel(data.emptyState.title, t)}</Heading>
        )}
        {data.emptyState.description && (
          <p className="text-muted-foreground type-body mt-1">
            {renderLabel(data.emptyState.description, t)}
          </p>
        )}
        {data.emptyState.cta && (
          <PageLink
            href={data.emptyState.cta.href}
            className="bg-primary text-primary-foreground rounded-small type-body mt-4 inline-flex items-center px-4 py-2 font-medium"
          >
            {renderLabel(data.emptyState.cta.label, t)}
          </PageLink>
        )}
      </div>
    );
  }

  return (
    <div ref={boxRef} className="grid grid-cols-[repeat(auto-fill,minmax(300px,1fr))] gap-4">
      {rows.map((row, index) => {
        // Preserve the row id verbatim — it may be a string/UUID, not just a
        // number — so selection works for non-numeric ids. Rows without an id
        // fall back to the index for a stable, unique React key and are not
        // selectable.
        const id = row.id as string | number | undefined;
        const key = id != null ? String(id) : `row-${index}`;
        const isSelected = enabled && id != null && selectedId === id;

        const canSelect = enabled && id != null;
        const editAddress = data.editHref ? interpolate(data.editHref, row) : undefined;
        const editHref = links.placeOf(editAddress) ? editAddress : undefined;
        const rowActions = visibleRowActions
          .map((action) => ({ action, state: actionStateOf(action, row) }))
          .filter(({ state }) => !state.hidden);
        const hasActions = canSelect || editHref != null || rowActions.length > 0;
        const nameId = `${baseId}-name-${index}`;

        return (
          // The click is for the mouse and for touch. The card is not a button,
          // because it holds other controls: the keyboard uses its "Open" control.
          // eslint-disable-next-line jsx-a11y/click-events-have-key-events, jsx-a11y/no-static-element-interactions
          <div
            key={key}
            onClick={canSelect ? () => select(id) : undefined}
            className={cn(
              "bg-card text-card-foreground rounded-medium relative border p-5 text-left transition-all",
              canSelect &&
                "hover:border-primary/50 hover:shadow-raised has-[[data-slot=row-open]:focus-visible]:outline-ring cursor-pointer has-[[data-slot=row-open]:focus-visible]:outline-2",
              isSelected && "border-selected",
            )}
          >
            {hasActions && (
              // A click on one of these does not open the card too.
              <div
                role="presentation"
                className="absolute top-3 right-3 flex items-center gap-1"
                onClick={(e) => e.stopPropagation()}
              >
                {canSelect && (
                  <RowOpenControl
                    row={row}
                    nameId={nameId}
                    onOpen={() => select(id)}
                    pressed={isSelected}
                  />
                )}
                <TooltipProvider>
                  {editHref && (
                    <Tooltip>
                      <TooltipTrigger asChild>
                        <Button
                          variant="ghost"
                          size="icon-xs"
                          asChild
                          aria-label={t("middag.ui.card.edit")}
                          aria-describedby={undefined}
                        >
                          <PageLink href={editHref}>
                            <HugeiconsIcon
                              icon={getIcon("edit") as unknown as IconSvgElement}
                              className="icon-sm"
                            />
                          </PageLink>
                        </Button>
                      </TooltipTrigger>
                      <TooltipContent>{t("middag.ui.card.edit")}</TooltipContent>
                    </Tooltip>
                  )}
                  {rowActions.map(({ action, state }) => {
                    const label = renderLabel(action.label, t);
                    const button = (
                      <Button
                        key={action.id}
                        variant="ghost"
                        // An action with no icon has nothing to draw, so it falls
                        // back to its label and is sized for text. Without this it
                        // renders as an empty, invisible button (#224).
                        size={action.icon ? "icon-xs" : "xs"}
                        className={cn(
                          isDangerIntent(action.intent) &&
                            "text-destructive hover:text-destructive",
                        )}
                        // Icon-only: named by aria-label, shown by a tooltip that
                        // the screen reader does not read a second time (#206).
                        aria-label={action.icon ? label : undefined}
                        {...(action.icon ? { "aria-describedby": undefined } : {})}
                        onClick={() => runRowAction(action, row)}
                        disabled={state.disabled}
                        // A disabled button has no tooltip, so its reason is a title.
                        title={state.disabled ? state.reason : undefined}
                      >
                        {state.loading ? (
                          <>
                            <Spinner className="icon-sm" />
                            {!action.icon && <span className="type-body-sm">{label}</span>}
                          </>
                        ) : action.icon ? (
                          <HugeiconsIcon
                            icon={getIcon(action.icon) as unknown as IconSvgElement}
                            className="icon-sm"
                          />
                        ) : (
                          <span className="type-body-sm">{label}</span>
                        )}
                      </Button>
                    );
                    if (!action.icon || state.disabled) return button;
                    return (
                      <Tooltip key={action.id}>
                        <TooltipTrigger asChild>{button}</TooltipTrigger>
                        <TooltipContent>{label}</TooltipContent>
                      </Tooltip>
                    );
                  })}
                </TooltipProvider>
              </div>
            )}
            <CardContent row={row} columns={data.columns} variant={variant} nameId={nameId} />
          </div>
        );
      })}
      {confirmDialog && (
        <ConfirmationDialog
          open={confirmDialog.open}
          onClose={handleCloseConfirm}
          onConfirm={handleConfirm}
          {...questionOf(confirmDialog.confirmation, t, confirmDialog.row)}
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
    </div>
  );
}

// ── Card variants ────────────────────────────────────────────────────────────

function CardContent({
  row,
  columns,
  variant,
  nameId,
}: {
  row: Record<string, unknown>;
  columns: CardGridColumnDef[];
  variant: string;
  /** Id of the name of the card, for the control that opens it. */
  nameId: string;
}): ReactElement {
  const Heading = `h${useHeadingLevel()}` as const;
  const { t } = useTranslation();
  if (variant === "store") {
    return <StoreCard row={row} nameId={nameId} />;
  }

  if (variant === "connector") {
    return <ConnectorCard row={row} nameId={nameId} />;
  }

  // Default variant: render columns as key-value pairs
  return (
    <div className="space-y-2">
      <Heading id={nameId} className="font-bold">
        {String(row.fullname ?? row.name ?? row.title ?? "")}
      </Heading>
      {columns
        .filter((col) => col.key !== "id" && col.key !== "fullname")
        .map((col) => (
          <div key={col.key} className="type-body flex items-center justify-between">
            <span className="text-muted-foreground">{renderLabel(col.label, t)}</span>
            <span className="font-medium">{formatValue(row[col.key], col.kind)}</span>
          </div>
        ))}
    </div>
  );
}

/**
 * Category colors (no meaning, only to tell providers and connector types
 * apart): the theme's highlight colors, background and text levels. Written out
 * in full so Tailwind generates each class.
 */
const HIGHLIGHT: Record<number, string> = {
  1: "bg-(--highlight-1-subtle) text-(--highlight-1-text)",
  2: "bg-(--highlight-2-subtle) text-(--highlight-2-text)",
  4: "bg-(--highlight-4-subtle) text-(--highlight-4-text)",
  7: "bg-(--highlight-7-subtle) text-(--highlight-7-text)",
  8: "bg-(--highlight-8-subtle) text-(--highlight-8-text)",
  9: "bg-(--highlight-9-subtle) text-(--highlight-9-text)",
};

function StoreCard({
  row,
  nameId,
}: {
  row: Record<string, unknown>;
  nameId: string;
}): ReactElement {
  const Heading = `h${useHeadingLevel()}` as const;
  const { t } = useTranslation();
  const provider = String(row.provider_type ?? row.idnumber ?? "");
  const status = String(row.status ?? "inactive");
  const initial = provider.charAt(0).toUpperCase() || "S";

  const logoColor = useMemo(() => {
    const colors: Record<string, string> = {
      woocommerce: HIGHLIGHT[7],
      eduzz: HIGHLIGHT[8],
      digitalmanagerguru: HIGHLIGHT[2],
    };
    return colors[provider.toLowerCase()] ?? HIGHLIGHT[9];
  }, [provider]);

  const statusColor = toneStyle(
    status === "active" ? "success" : status === "error" ? "danger" : "neutral",
  ).pill;

  return (
    <>
      <div className="mb-3 flex items-center gap-3">
        <div
          className={cn(
            "rounded-small type-heading-xs flex h-10 w-10 items-center justify-center",
            logoColor,
          )}
        >
          {initial}
        </div>
        <div className="min-w-0 flex-1">
          <TruncatedText as={Heading} id={nameId} className="font-bold">
            {String(row.fullname ?? "")}
          </TruncatedText>
          <div className="text-muted-foreground type-body-sm">{provider}</div>
        </div>
      </div>
      <div className="flex items-center justify-between border-t pt-3">
        <span
          className={cn(
            "rounded-round type-body-sm inline-flex items-center gap-1 px-2 py-0.5 font-medium",
            statusColor,
          )}
        >
          <span className="rounded-round h-1.5 w-1.5 bg-current" />
          {t(`middag.ui.card.status.${status}`, { defaultValue: status })}
        </span>
      </div>
    </>
  );
}

function ConnectorCard({
  row,
  nameId,
}: {
  row: Record<string, unknown>;
  nameId: string;
}): ReactElement {
  const Heading = `h${useHeadingLevel()}` as const;
  const { t } = useTranslation();
  const type = String(row.connector_type ?? "");
  const extension = String(row.extension ?? "");
  const status = String(row.status ?? "unconfigured");
  const latency = row.latency_ms != null ? `${row.latency_ms}ms` : "—";
  const initial = type.charAt(0).toUpperCase() || "C";

  const typeColor = useMemo(() => {
    const colors: Record<string, string> = {
      http_api: HIGHLIGHT[1],
      oauth2: HIGHLIGHT[4],
      webhook: HIGHLIGHT[7],
      sdk: HIGHLIGHT[2],
    };
    return colors[type.toLowerCase()] ?? HIGHLIGHT[9];
  }, [type]);

  const statusColor = toneStyle(
    status === "connected"
      ? "success"
      : status === "degraded"
        ? "warning"
        : status === "disconnected" || status === "error"
          ? "danger"
          : "neutral",
  ).pill;

  return (
    <>
      <div className="mb-3 flex items-center gap-3">
        <div
          className={cn(
            "rounded-small type-heading-xs flex h-10 w-10 items-center justify-center",
            typeColor,
          )}
        >
          {initial}
        </div>
        <div className="min-w-0 flex-1">
          <TruncatedText as={Heading} id={nameId} className="font-bold">
            {String(row.fullname ?? "")}
          </TruncatedText>
          <div className="text-muted-foreground type-body-sm">
            {type} · {extension}
          </div>
        </div>
      </div>
      <div className="flex items-center justify-between border-t pt-3">
        <span
          className={cn(
            "rounded-round type-body-sm inline-flex items-center gap-1 px-2 py-0.5 font-medium",
            statusColor,
          )}
        >
          <span className="rounded-round h-1.5 w-1.5 bg-current" />
          {t(`middag.ui.card.status.${status}`, { defaultValue: status })}
        </span>
        <span className="text-muted-foreground type-body-sm">{latency}</span>
      </div>
    </>
  );
}

function formatValue(value: unknown, kind?: string): string {
  if (value === null || value === undefined) return "—";
  if (kind === "boolean") return value ? "✓" : "✗";
  if (kind === "timestamp" && typeof value === "number") {
    return new Date(value * 1000).toLocaleDateString();
  }
  return String(value);
}
