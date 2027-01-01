/**
 * Built-in cell renderers for DataTable column types.
 *
 * Each renderer conforms to CellRendererProps so it can be registered
 * in the cell registry. Consumers can register custom renderers for
 * new cell types without modifying DataTable.
 *
 * @see Page Builder v2 spec §Gap 5
 */

import { useMemo, type ReactElement } from "react";
import { Cancel01Icon, Tick02Icon } from "@hugeicons/core-free-icons";
import { HugeiconsIcon, type IconSvgElement } from "@hugeicons/react";

import { useThemeOverrides } from "@/base/theme/theme-context";
import { getIcon, hasIcon } from "@/base/utils/icons";
import { formatTimestamp } from "@/base/utils/time";
import { resolveTone, toneStyle, type KnownTone } from "@/base/utils/tone";
import type {
  AnnotatedValue,
  LinkGroupItem,
  LinkStatusItem,
  ProgressValue,
  RichStatusValue,
} from "@/contracts/block-data";
import { EntityLink } from "@/engine/EntityRoutes";
import { PageLink, usePageLinks } from "@/engine/PageLinks";
import { renderLabel } from "@/i18n/render-label";
import { useTranslation } from "@/i18n/useTranslation";
import { cn } from "@/lib/utils";
import { Button } from "@/primitives/reui/button";

import type { CellRendererProps } from "./cell-registry";
import { sanitizeHtmlToReact } from "./sanitize-html";
import { titleWhenCut } from "./title-when-cut";

// ---------------------------------------------------------------------------
// Status-to-tone mapping
// ---------------------------------------------------------------------------

const DEFAULT_STATUS_MAP: Record<string, KnownTone> = {
  // ---- success ----
  active: "success",
  enabled: "success",
  connected: "success",
  healthy: "success",
  success: "success",
  completed: "success",
  published: "success",
  approved: "success",
  paid: "success",
  granted: "success",
  delivered: "success",
  available: "success",
  yes: "success",
  // ---- warning ----
  pending: "warning",
  degraded: "warning",
  warning: "warning",
  low_stock: "warning",
  expiring: "warning",
  in_progress: "warning",
  slow: "warning",
  open: "warning",
  incomplete: "warning",
  outdated: "warning",
  // ---- neutral ----
  inactive: "neutral",
  disabled: "neutral",
  draft: "neutral",
  archived: "neutral",
  unknown: "neutral",
  closed: "neutral",
  no: "neutral",
  // ---- danger ----
  error: "danger",
  failed: "danger",
  disconnected: "danger",
  cancelled: "danger",
  rejected: "danger",
  blocked: "danger",
  revoked: "danger",
  expired: "danger",
  abandoned: "danger",
  bounced: "danger",
  // PT-BR status labels (used by Moodle/WP consumers)
  ativo: "success",
  publicado: "success",
  "conclu\u00eddo": "success",
  pendente: "warning",
  rascunho: "neutral",
  arquivado: "neutral",
  inativo: "neutral",
  erro: "danger",
  falhou: "danger",
};

function resolveStatusTone(status: string, statusMap?: Record<string, string>): KnownTone {
  // The lookup is case-insensitive on both sides: the displayed value and the
  // caller's keys are lowercased, so `{ Aprovado: "success" }` matches "APROVADO".
  const callerMap = Object.fromEntries(
    Object.entries(statusMap ?? {}).map(([key, intent]) => [key.toLowerCase(), intent]),
  );
  const merged: Record<string, string> = { ...DEFAULT_STATUS_MAP, ...callerMap };
  // statusMap values are an open Tone: a tone this renderer does not know
  // degrades to neutral.
  return resolveTone(merged[status.toLowerCase()]);
}

// ---------------------------------------------------------------------------
// Cell renderers (CellRendererProps-compatible)
// ---------------------------------------------------------------------------

/** The pill of a state. The theme changes its style and its corner, and never its color. */
function useStatusPill(tone: Parameters<typeof toneStyle>[0]): string {
  const { badge } = useThemeOverrides();
  const { pill, text } = toneStyle(tone);
  return cn(
    badge.rounded ? "rounded-round" : "rounded-small",
    badge.variant === "outline"
      ? ["border-border bg-background border py-px", text]
      : ["py-0.5", pill],
  );
}

export function StatusCell({ value, column }: CellRendererProps): ReactElement {
  const pill = useStatusPill(resolveStatusTone(String(value), column.statusMap));
  if (value == null) return <span className="text-muted-foreground">&mdash;</span>;
  return (
    <span
      className={cn("type-body-sm inline-flex items-center px-2 leading-none font-medium", pill)}
    >
      {String(value)}
    </span>
  );
}

export function BooleanCell({ value }: CellRendererProps): ReactElement {
  if (value == null) return <span className="text-muted-foreground">&mdash;</span>;
  return value ? (
    <HugeiconsIcon icon={Tick02Icon} className="text-success-text icon-md" />
  ) : (
    <HugeiconsIcon icon={Cancel01Icon} className="text-muted-foreground icon-md" />
  );
}

export function TimestampCell({ value, column }: CellRendererProps): ReactElement {
  const { locale } = useTranslation();
  if (value == null) return <span className="text-muted-foreground">&mdash;</span>;
  let ts = typeof value === "number" ? value : Number(value);
  if (Number.isNaN(ts) && typeof value === "string") {
    const parsed = Date.parse(value);
    if (!Number.isNaN(parsed)) ts = Math.floor(parsed / 1000);
  }
  if (Number.isNaN(ts)) return <span className="text-muted-foreground">&mdash;</span>;
  return (
    <time dateTime={new Date(ts * 1000).toISOString()} title={new Date(ts * 1000).toLocaleString()}>
      {formatTimestamp(ts, column.timestampFormat, locale)}
    </time>
  );
}

export function LinkCell({ value, row, column }: CellRendererProps): ReactElement {
  if (value == null) return <span className="text-muted-foreground">&mdash;</span>;

  // Entity resolution (preferred)
  if (column.entityType && column.entityIdField && row) {
    const entityId = row[column.entityIdField];
    if (entityId != null) {
      return (
        <EntityLink type={column.entityType} id={entityId as string | number}>
          {String(value)}
        </EntityLink>
      );
    }
  }

  // Inline href fallback
  if (column.href && row) {
    const resolved = column.href.replace(/\{(\w+)\}/g, (_, key: string) => String(row[key] ?? ""));
    return (
      <PageLink
        href={resolved}
        onClick={(event) => event.stopPropagation()}
        className="text-primary hover:underline"
      >
        {String(value)}
      </PageLink>
    );
  }

  return <span>{String(value)}</span>;
}

// ---------------------------------------------------------------------------
// Rich cell renderers (already CellRendererProps-compatible)
// ---------------------------------------------------------------------------

export function RichStatusCell({ value }: CellRendererProps): ReactElement {
  const { t } = useTranslation();
  const pill = useStatusPill((value as RichStatusValue | null | undefined)?.tone);
  if (value == null) return <span className="text-muted-foreground">&mdash;</span>;

  const data = value as RichStatusValue;

  return (
    <span
      className={cn(
        "type-body-sm inline-flex items-center gap-1 px-2 leading-none font-medium",
        pill,
      )}
    >
      {data.icon && hasIcon(data.icon) && (
        <HugeiconsIcon
          icon={getIcon(data.icon) as unknown as IconSvgElement}
          className="icon-xs shrink-0"
          aria-hidden="true"
        />
      )}
      {renderLabel(data.label, t)}
    </span>
  );
}

export function HtmlCell({ value }: CellRendererProps): ReactElement {
  const { placeOf } = usePageLinks();
  const isEmpty = value == null || value === "";
  const content = useMemo(
    () => (isEmpty ? null : sanitizeHtmlToReact(String(value), (href) => placeOf(href) !== null)),
    [isEmpty, placeOf, value],
  );

  if (isEmpty) {
    return <span className="text-muted-foreground">&mdash;</span>;
  }

  return <span>{content}</span>;
}

export function LinkGroupCell({ value }: CellRendererProps): ReactElement {
  const { placeOf } = usePageLinks();
  const { t } = useTranslation();
  if (!Array.isArray(value) || value.length === 0) {
    return <span className="text-muted-foreground">&mdash;</span>;
  }

  const items = value as LinkGroupItem[];
  const visible = items.filter((item) => placeOf(item.href) !== null);

  if (visible.length === 0) {
    return <span className="text-muted-foreground">&mdash;</span>;
  }

  return (
    <div className="flex items-center justify-center gap-1">
      {visible.map((item, index) => (
        <Button
          key={index}
          variant="ghost"
          size="icon-xs"
          asChild
          title={renderLabel(item.label, t)}
        >
          <PageLink href={item.href} target={item.external ? "_blank" : undefined}>
            <HugeiconsIcon
              icon={getIcon(item.icon) as unknown as IconSvgElement}
              className="icon-sm"
            />
          </PageLink>
        </Button>
      ))}
    </div>
  );
}

/** Links one under the other, each with how it is, in words. */
export function LinkStatusCell(props: CellRendererProps): ReactElement {
  const { value } = props;
  const { t } = useTranslation();
  if (!Array.isArray(value) || value.length === 0) {
    return <span className="text-muted-foreground">&mdash;</span>;
  }

  return (
    <ul className="space-y-1">
      {(value as LinkStatusItem[]).map((item, index) => (
        <li key={index} className="flex flex-wrap items-center gap-x-2 gap-y-1">
          <PageLink
            href={item.href}
            onClick={(event) => event.stopPropagation()}
            className="text-primary hover:underline"
          >
            {renderLabel(item.label, t)}
          </PageLink>
          {item.status && <RichStatusCell {...props} value={item.status} />}
        </li>
      ))}
    </ul>
  );
}

export function AnnotatedCell({ value }: CellRendererProps): ReactElement {
  const { t } = useTranslation();
  if (value == null) return <span className="text-muted-foreground">&mdash;</span>;

  // Graceful fallback: plain string → render as text
  if (typeof value === "string" || typeof value === "number") {
    return <span>{String(value)}</span>;
  }

  const data = value as AnnotatedValue;
  // A missing, unknown or neutral tone is the neutral state, drawn as plain
  // text: the annotated text is the cell's main content, so the neutral state
  // must not mute it. Any other known tone colours the text.
  const tone = resolveTone(data.tone);
  const colorClass = tone === "neutral" ? undefined : toneStyle(tone).text;

  return (
    <div className="flex items-center gap-2">
      {data.badge && (
        <span
          className={cn(
            "rounded-small type-heading-2xs inline-flex size-[18px] shrink-0 items-center justify-center",
            toneStyle(data.badge.tone).pill,
          )}
        >
          {renderLabel(data.badge.label, t)}
        </span>
      )}
      <div className="min-w-0">
        <span className={colorClass ? `font-medium ${colorClass}` : "font-medium"}>
          {data.text}
        </span>
        {data.sublabel && (
          <span
            className="text-muted-foreground type-code-block block truncate"
            onMouseEnter={titleWhenCut}
          >
            {data.sublabel}
          </span>
        )}
      </div>
    </div>
  );
}

export function ProgressCell({ value }: CellRendererProps): ReactElement {
  const { t } = useTranslation();
  if (value == null) return <span className="text-muted-foreground">&mdash;</span>;

  // Accept either a structured ProgressValue or a bare number (treated as the value out of 100).
  // Arrays and other non-object types fall through to the em-dash fallback.
  let data: ProgressValue;
  if (typeof value === "number") {
    data = { value };
  } else if (typeof value === "object" && !Array.isArray(value)) {
    data = value as ProgressValue;
  } else if (typeof value === "string") {
    const parsed = Number(value);
    if (Number.isNaN(parsed)) return <span className="text-muted-foreground">&mdash;</span>;
    data = { value: parsed };
  } else {
    return <span className="text-muted-foreground">&mdash;</span>;
  }

  if (typeof data.value !== "number" || Number.isNaN(data.value)) {
    return <span className="text-muted-foreground">&mdash;</span>;
  }

  const max = data.max != null && data.max > 0 ? data.max : 100;
  const pct = Math.max(0, Math.min(100, (data.value / max) * 100));
  const label = renderLabel(data.label, t) || `${Math.round(pct)}%`;
  // A missing, unknown or neutral tone is the neutral state, which a progress
  // bar fills with the primary colour (a grey bar would read as disabled).
  // Any other known tone colours the bar.
  const tone = resolveTone(data.tone);
  const barClass = tone === "neutral" ? "bg-primary" : toneStyle(tone).solid;

  return (
    <div className="flex items-center gap-2">
      <div
        role="progressbar"
        aria-label={label}
        aria-valuenow={Math.round(pct)}
        aria-valuemin={0}
        aria-valuemax={100}
        className="bg-muted rounded-round relative h-1.5 w-full min-w-[60px] flex-1 overflow-hidden"
      >
        <div
          className={cn("rounded-round h-full transition-all", barClass)}
          style={{ width: `${pct}%` }}
        />
      </div>
      <span className="text-muted-foreground type-body-sm w-9 shrink-0 text-right tabular-nums">
        {label}
      </span>
    </div>
  );
}
