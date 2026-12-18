/**
 * StatusIndicator — status icon with optional label.
 *
 * Each state has its own icon (check, alert, X, dash), so the shape says the
 * state where a coloured dot said it by colour alone (middag-react#206).
 *
 * Used by DataTable status cells, detail panels, and anywhere status display is needed.
 */

import type { ReactElement } from "react";
import { HugeiconsIcon } from "@hugeicons/react";

import { toneIcon, toneStyle, type KnownTone } from "@/base/utils/tone";
import { useTranslation } from "@/i18n/useTranslation";
import { cn } from "@/lib/utils";

export type IndicatorSize = "sm" | "md";

export interface StatusIndicatorProps {
  status: string;
  label?: string;
  size?: IndicatorSize;
}

const STATUS_TONES: Record<string, KnownTone> = {
  connected: "success",
  active: "success",
  healthy: "success",
  success: "success",
  degraded: "warning",
  warning: "warning",
  pending: "warning",
  disconnected: "danger",
  failed: "danger",
  error: "danger",
  inactive: "neutral",
  unknown: "neutral",
};

function getStatusTone(status: string): KnownTone {
  return STATUS_TONES[status.toLowerCase()] ?? "neutral";
}

export function StatusIndicator({
  status,
  label,
  size = "sm",
}: StatusIndicatorProps): ReactElement {
  const { t } = useTranslation();
  const tone = getStatusTone(status);
  const iconSize = size === "sm" ? "size-3.5" : "size-4";

  return (
    <span
      className="inline-flex items-center gap-2"
      aria-label={t("middag.ui.status.label", { value: label ?? status })}
    >
      <HugeiconsIcon
        icon={toneIcon(tone)}
        data-tone={tone}
        className={cn("shrink-0", iconSize, toneStyle(tone).text)}
        aria-hidden="true"
      />
      {label && <span className="text-foreground type-body">{label}</span>}
    </span>
  );
}
