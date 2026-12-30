/**
 * StatusBar — horizontal strip of status indicators with colored dots.
 */

import type { ReactElement } from "react";

import { resolveTone, toneStyle } from "@/base/utils/tone";
import type { Tone } from "@/contracts/generated";
import { PageLink, usePageLinks } from "@/engine/PageLinks";
import { useTranslation } from "@/i18n/useTranslation";
import { cn } from "@/lib/utils";
import { Skeleton } from "@/primitives/reui/skeleton";
import {
  Tooltip,
  TooltipContent,
  TooltipProvider,
  TooltipTrigger,
} from "@/primitives/reui/tooltip";

export interface StatusBarItem {
  key: string;
  label: string;
  value: string;
  /** Semantic colour of the item; an unknown tone is drawn as neutral. */
  tone: Tone;
  tooltip?: string;
  href?: string;
}

export interface StatusBarProps {
  items: StatusBarItem[];
  isLoading?: boolean;
  /** Accent of the whole bar. Absent: no accent. */
  tone?: Tone;
}

function StatusBarItemComponent({ item }: { item: StatusBarItem }): ReactElement {
  const { t } = useTranslation();
  const tone = resolveTone(item.tone);
  const opens = usePageLinks().placeOf(item.href) !== null;
  const content = (
    <span
      className="flex items-center gap-2"
      aria-label={t("middag.ui.status.item", {
        label: item.label,
        value: item.value,
        appearance: t(`middag.ui.status.appearance_${tone}`),
      })}
    >
      <span
        className={cn("rounded-round h-2 w-2 shrink-0", toneStyle(tone).solid)}
        aria-hidden="true"
      />
      <span className="text-muted-foreground type-body-sm">{item.label}</span>
      <span className="type-body font-bold tabular-nums">{item.value}</span>
    </span>
  );

  if (item.tooltip) {
    return (
      <TooltipProvider>
        <Tooltip>
          <TooltipTrigger asChild>
            {opens ? (
              <PageLink
                href={item.href}
                className="hover:bg-accent/50 rounded-small px-2 py-1 transition-colors"
              >
                {content}
              </PageLink>
            ) : (
              <span className="px-2 py-1">{content}</span>
            )}
          </TooltipTrigger>
          <TooltipContent>{item.tooltip}</TooltipContent>
        </Tooltip>
      </TooltipProvider>
    );
  }

  if (opens) {
    return (
      <PageLink
        href={item.href}
        className="hover:bg-accent/50 rounded-small px-2 py-1 transition-colors"
      >
        {content}
      </PageLink>
    );
  }

  return <span className="px-2 py-1">{content}</span>;
}

export function StatusBar({ items, isLoading, tone }: StatusBarProps): ReactElement | null {
  const { t } = useTranslation();
  if (isLoading) {
    return (
      <div className="flex flex-wrap gap-4" role="status" aria-label={t("middag.ui.status.system")}>
        {[1, 2, 3, 4].map((i) => (
          <Skeleton key={i} className={cn("h-4", i % 2 === 0 ? "w-28" : "w-20")} />
        ))}
      </div>
    );
  }

  if (items.length === 0) return null;

  return (
    <div
      role="status"
      // The accent is colour only: an accented strip names its tone too.
      aria-label={
        tone != null
          ? `${t("middag.ui.status.system")}, ${t(`middag.ui.status.appearance_${resolveTone(tone)}`)}`
          : t("middag.ui.status.system")
      }
      data-tone={tone != null ? resolveTone(tone) : undefined}
      className={cn(
        "flex flex-wrap gap-4",
        tone != null && cn("rounded-small p-2", toneStyle(tone).accent),
      )}
    >
      {items.map((item) => (
        <StatusBarItemComponent key={item.key} item={item} />
      ))}
    </div>
  );
}
