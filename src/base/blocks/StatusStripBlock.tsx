/**
 * StatusStripBlock — horizontal status indicators strip.
 *
 * Delegates to StatusBar partial. Derives score item if score is present. The
 * strip `tone` is the accent of the whole container; absent means no accent.
 */

import type { ReactElement } from "react";

import { StatusBar, type StatusBarItem } from "@/base/partials/StatusBar";
import type { StatusStripBlockData, Tone } from "@/contracts/block-data";
import type { BlockProps } from "@/engine/registries";
import { renderLabel } from "@/i18n/render-label";
import { useTranslation } from "@/i18n/useTranslation";

function scoreToTone(score: number): Tone {
  if (score >= 80) return "success";
  if (score >= 60) return "warning";
  return "danger";
}

export function StatusStripBlock({ block }: BlockProps<StatusStripBlockData>): ReactElement | null {
  const { t } = useTranslation();
  const { data, meta } = block;
  const isLoading = meta?.loading === true;

  const items: StatusBarItem[] = [];

  if (data.score !== undefined) {
    items.push({
      key: "__score",
      label: t("middag.ui.status.score"),
      value: `${data.score}%`,
      tone: scoreToTone(data.score),
    });
  }

  items.push(
    ...data.items.map((item) => ({
      ...item,
      label: renderLabel(item.label, t),
      tooltip: renderLabel(item.tooltip, t) || undefined,
    })),
  );

  if (items.length === 0 && !isLoading) return null;

  return <StatusBar items={items} isLoading={isLoading} tone={data.tone} />;
}
