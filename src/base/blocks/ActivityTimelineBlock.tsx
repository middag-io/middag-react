/**
 * ActivityTimelineBlock — grouped activity timeline.
 *
 * Renders timeline entries grouped by date. Supports load more with a partial reload.
 * Stub implementation until TimelineList partial is available.
 */

import { useState, type ReactElement } from "react";
import { HugeiconsIcon } from "@hugeicons/react";

import { useFocusAfterRemoval } from "@/base/hooks/useFocusAfterRemoval";
import { EmptyPlaceholder } from "@/base/partials/EmptyPlaceholder";
import { useHeadingLevel } from "@/base/utils/heading-level";
import { getIcon } from "@/base/utils/icons";
import { formatISO, formatRelativeTime } from "@/base/utils/time";
import { toneStyle } from "@/base/utils/tone";
import type { ActivityTimelineBlockData } from "@/contracts/block-data";
import { PageLink } from "@/engine/PageLinks";
import type { BlockProps } from "@/engine/registries";
import { renderLabel } from "@/i18n/render-label";
import { useTranslation } from "@/i18n/useTranslation";
import { placeOf } from "@/lib/links";
import { router } from "@/lib/transport";
import { usePage } from "@/lib/transport-react";
import { cn } from "@/lib/utils";
import { Button } from "@/primitives/reui/button";
import { Skeleton } from "@/primitives/reui/skeleton";

export function ActivityTimelineBlock({
  block,
}: BlockProps<ActivityTimelineBlockData>): ReactElement {
  const { t, locale } = useTranslation();
  const Heading = `h${useHeadingLevel()}` as const;
  const { meta, key } = block;
  // Honor Inertia v3 prop merging. Load-more reloads the top-level prop named
  // `key` (see handleLoadMore `only: [key]`); when the backend marks it with
  // `mergeProps`/`prependProps`/`deepMergeProps`, Inertia core accumulates the
  // entries onto the live page prop before render. Read that merged value when
  // present, falling back to the contract-embedded data on initial render (or
  // when the host keeps the timeline payload inside the PageContract).
  const pageProps = usePage().props as Record<string, unknown>;
  const data = (pageProps[key] as ActivityTimelineBlockData | undefined) ?? block.data;
  const isLoading = meta?.loading === true;
  const [isLoadingMore, setIsLoadingMore] = useState(false);
  const boxRef = useFocusAfterRemoval<HTMLOListElement>();

  // Optimistic read state. Clicking "mark as read" acknowledges the entry
  // locally (so the action flips to a "Read" marker immediately) and POSTs to the
  // entry's markReadHref to persist. Server-confirmed entries arrive with read=true.
  const [ackedIds, setAckedIds] = useState<Set<string>>(new Set());

  const handleMarkRead = (href: string, id: string) => {
    setAckedIds((prev) => new Set(prev).add(id));
    router.post(href, {}, { preserveState: true, preserveScroll: true, only: [key] });
  };

  // The answer is a part of this page, so only this site can give it.
  const loadMoreHref =
    placeOf(data.loadMoreHref, undefined) === "here" ? data.loadMoreHref : undefined;

  const handleLoadMore = () => {
    if (!loadMoreHref || isLoadingMore) return;
    setIsLoadingMore(true);
    router.get(
      loadMoreHref,
      {},
      {
        preserveState: true,
        preserveScroll: true,
        only: [key],
        onFinish: () => setIsLoadingMore(false),
      },
    );
  };

  if (isLoading) {
    return (
      <div className="space-y-4">
        {[1, 2, 3].map((i) => (
          <div key={i} className="flex gap-3">
            <Skeleton className="rounded-round h-6 w-6 shrink-0" />
            <div className="flex-1 space-y-2">
              <Skeleton className="h-4 w-48" />
              <Skeleton className="h-3 w-32" />
            </div>
          </div>
        ))}
      </div>
    );
  }

  const allEntries = data.groups.flatMap((g) => g.entries);
  if (allEntries.length === 0) {
    return (
      <EmptyPlaceholder variant="inline" icon="clock" title={t("middag.ui.activity.no_activity")} />
    );
  }

  return (
    <ol
      ref={boxRef}
      role="list"
      aria-label={t("middag.ui.activity.timeline_label")}
      className="space-y-6"
    >
      {data.groups.map((group, index) => (
        <li key={index}>
          <Heading className="text-muted-foreground type-heading-2xs mb-3">
            {renderLabel(group.label, t)}
          </Heading>
          <ol className="space-y-3">
            {group.entries.map((entry) => (
              <li
                key={entry.id}
                className="hover:bg-accent/50 rounded-small flex gap-3 p-2 transition-colors"
              >
                <span
                  className={cn(
                    "rounded-round flex h-6 w-6 shrink-0 items-center justify-center",
                    toneStyle(entry.tone).solid,
                    toneStyle(entry.tone).onSolid,
                  )}
                >
                  <HugeiconsIcon icon={getIcon(entry.icon)} className="icon-sm" />
                </span>
                <div className="min-w-0 flex-1">
                  <div className="flex items-baseline justify-between gap-2">
                    <p className="type-body">
                      {entry.actorHref ? (
                        <PageLink
                          href={entry.actorHref}
                          className="text-primary font-medium underline underline-offset-2"
                        >
                          {entry.actor || t("middag.ui.activity.system_actor")}
                        </PageLink>
                      ) : (
                        <span className="font-medium">
                          {entry.actor || t("middag.ui.activity.system_actor")}
                        </span>
                      )}{" "}
                      {entry.action}
                    </p>
                    <time
                      dateTime={formatISO(entry.timestamp)}
                      className="text-muted-foreground type-body-sm shrink-0"
                      title={formatISO(entry.timestamp)}
                    >
                      {formatRelativeTime(entry.timestamp, locale)}
                    </time>
                  </div>
                  {entry.markReadHref &&
                    (entry.read || ackedIds.has(entry.id) ? (
                      <span className="text-muted-foreground type-body-sm mt-1 inline-block">
                        {t("middag.ui.activity.read")}
                      </span>
                    ) : (
                      <Button
                        variant="ghost"
                        size="sm"
                        className="type-body-sm mt-1 h-auto px-2 py-0.5"
                        onClick={() => handleMarkRead(entry.markReadHref!, entry.id)}
                      >
                        {t("middag.ui.activity.mark_read")}
                      </Button>
                    ))}
                </div>
              </li>
            ))}
          </ol>
        </li>
      ))}

      {data.hasMore && loadMoreHref && (
        <li className="flex justify-center pt-2">
          <Button
            variant="ghost"
            size="sm"
            onClick={handleLoadMore}
            // Not `disabled`: a browser takes the focus from a disabled button.
            aria-disabled={isLoadingMore || undefined}
            className="aria-disabled:opacity-disabled"
            aria-label={t("middag.ui.activity.load_more_label")}
          >
            {isLoadingMore ? t("middag.ui.loading") : t("middag.ui.load_more")}
          </Button>
        </li>
      )}
    </ol>
  );
}
