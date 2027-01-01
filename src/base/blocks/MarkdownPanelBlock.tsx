/**
 * MarkdownPanelBlock — renders sanitized markdown content in a Card.
 *
 * Delegates to MarkdownContent partial when available.
 * Stub renders raw content in a prose-style container.
 */

import { lazy, Suspense, type ReactElement } from "react";

import { deeperHeadingLevel, useHeadingLevel } from "@/base/utils/heading-level";
import type { MarkdownPanelBlockData } from "@/contracts/block-data";
import type { BlockProps } from "@/engine/registries";
import { renderLabel } from "@/i18n/render-label";
import { useTranslation } from "@/i18n/useTranslation";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/primitives/reui/card";
import { Skeleton } from "@/primitives/reui/skeleton";

// Lazy load MarkdownContent to keep bundle small (react-markdown ~55KB)
const MarkdownContent = lazy(() =>
  import("@/base/partials/MarkdownContent").then((m) => ({
    default: m.MarkdownContent,
  })),
);

function MarkdownSkeleton(): ReactElement {
  return (
    <div className="space-y-3">
      <Skeleton className="h-4 w-[90%]" />
      <Skeleton className="h-4 w-[75%]" />
      <Skeleton className="h-4 w-[85%]" />
      <Skeleton className="h-4 w-[60%]" />
    </div>
  );
}

export function MarkdownPanelBlock({ block }: BlockProps<MarkdownPanelBlockData>): ReactElement {
  const { t } = useTranslation();
  const { data, title, meta } = block;
  const isLoading = meta?.loading === true;
  const level = useHeadingLevel();
  const heading = renderLabel(title, t);
  const subtitle = renderLabel(block.subtitle, t);

  return (
    <Card>
      {(heading || subtitle) && (
        <CardHeader>
          {heading && (
            <CardTitle role="heading" aria-level={level} className="type-heading-md">
              {heading}
            </CardTitle>
          )}
          {subtitle && <CardDescription>{subtitle}</CardDescription>}
        </CardHeader>
      )}
      <CardContent className="p-6">
        {isLoading ? (
          <MarkdownSkeleton />
        ) : (
          <Suspense fallback={<MarkdownSkeleton />}>
            <MarkdownContent
              content={data.content}
              maxHeight={data.maxHeight}
              headingLevel={heading ? deeperHeadingLevel(level) : level}
            />
          </Suspense>
        )}
      </CardContent>
    </Card>
  );
}

MarkdownPanelBlock.drawsTitle = true;
