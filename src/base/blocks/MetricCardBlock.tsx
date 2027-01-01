/**
 * MetricCardBlock — KPI card with value, delta, icon, and optional link.
 */

import type { ReactElement } from "react";
import { ArrowDown01Icon, ArrowUp01Icon } from "@hugeicons/core-free-icons";
import { HugeiconsIcon } from "@hugeicons/react";

import { BlockHeading } from "@/base/partials/BlockHeading";
import { useHeadingLevel } from "@/base/utils/heading-level";
import { getIcon } from "@/base/utils/icons";
import { knownValue } from "@/base/utils/php-wire";
import type { MetricCardBlockData } from "@/contracts/block-data";
import { PageLink, usePageLinks } from "@/engine/PageLinks";
import type { BlockProps } from "@/engine/registries";
import { renderLabel } from "@/i18n/render-label";
import { useTranslation } from "@/i18n/useTranslation";
import { cn } from "@/lib/utils";
import { Card, CardContent, CardHeader } from "@/primitives/reui/card";
import { Skeleton } from "@/primitives/reui/skeleton";
import {
  Tooltip,
  TooltipContent,
  TooltipProvider,
  TooltipTrigger,
} from "@/primitives/reui/tooltip";

function inferDeltaDirection(
  delta?: string,
  explicit?: "positive" | "negative" | "neutral",
): "positive" | "negative" | "neutral" {
  if (explicit) return explicit;
  if (!delta) return "neutral";
  if (delta.startsWith("+") || delta.startsWith("↑")) return "positive";
  if (delta.startsWith("-") || delta.startsWith("↓")) return "negative";
  return "neutral";
}

function formatValue(value: string | number, locale = "pt-BR", compact = false): string {
  if (typeof value === "string") return value;
  if (compact || value >= 100_000) {
    return new Intl.NumberFormat(locale, { notation: "compact" }).format(value);
  }
  return new Intl.NumberFormat(locale).format(value);
}

/** Delta directions the card colours; any other value is inferred from the delta sign. */
const DELTA_DIRECTIONS = ["positive", "negative", "neutral"] as const;

const DELTA_STYLES = {
  positive: "text-success-text",
  negative: "text-destructive-text",
  neutral: "text-muted-foreground",
};

export function MetricCardBlock({ block }: BlockProps<MetricCardBlockData>): ReactElement {
  const { t } = useTranslation();
  const { data, meta } = block;
  const opens = usePageLinks().placeOf(data.href) !== null;
  const label = renderLabel(data.label, t);
  const level = useHeadingLevel();
  // A title that only repeats the name of the number is not drawn twice.
  const blockTitle = renderLabel(block.title, t);
  const title = blockTitle === label ? "" : blockTitle;
  const subtitle = renderLabel(block.subtitle, t);
  const heading = <BlockHeading title={title} subtitle={subtitle} level={level} />;
  const isLoading = meta?.loading === true;
  const direction = inferDeltaDirection(
    data.delta,
    knownValue(data.deltaDirection, DELTA_DIRECTIONS),
  );

  if (isLoading) {
    return (
      <Card>
        <CardHeader className="pb-2">
          {heading}
          <Skeleton className="rounded-small h-5 w-5" />
        </CardHeader>
        <CardContent className="space-y-2">
          <Skeleton className="h-8 w-24" />
          <Skeleton className="h-3 w-12" />
          <Skeleton className="h-4 w-32" />
        </CardContent>
      </Card>
    );
  }

  const formattedValue = formatValue(data.value, data.locale, data.compact);

  const cardContent = (
    <Card
      className={cn(
        "duration-normal flex-1 gap-3 py-4 transition-shadow",
        opens && "hover:bg-accent/50 hover:shadow-raised cursor-pointer",
      )}
    >
      <CardHeader className="pb-0">
        {heading}
        {data.icon && (
          <HugeiconsIcon icon={getIcon(data.icon)} className="icon-lg text-muted-foreground" />
        )}
      </CardHeader>
      <CardContent>
        <p className="text-muted-foreground type-body-sm">{label}</p>
        <p className="text-foreground type-metric-md">{formattedValue}</p>
        {data.delta && (
          <p className={cn("type-body-sm mt-1 flex items-center gap-1", DELTA_STYLES[direction])}>
            {direction === "positive" && <HugeiconsIcon icon={ArrowUp01Icon} className="icon-xs" />}
            {direction === "negative" && (
              <HugeiconsIcon icon={ArrowDown01Icon} className="icon-xs" />
            )}
            {data.delta}
          </p>
        )}
      </CardContent>
    </Card>
  );

  if (opens) {
    const ariaLabel =
      direction === "neutral"
        ? t("middag.ui.metric.aria_value", { label, value: formattedValue })
        : t(
            direction === "positive"
              ? "middag.ui.metric.aria_increase"
              : "middag.ui.metric.aria_decrease",
            { label, value: formattedValue, delta: data.delta },
          );

    return (
      <TooltipProvider>
        <Tooltip>
          <TooltipTrigger asChild>
            <PageLink
              href={data.href}
              // The name of the link is its whole content, so it starts with the heading.
              aria-label={[title, subtitle, ariaLabel].filter(Boolean).join(". ")}
              className="flex h-full flex-col"
            >
              {cardContent}
            </PageLink>
          </TooltipTrigger>
          <TooltipContent>{t("middag.ui.metric.view_details")}</TooltipContent>
        </Tooltip>
      </TooltipProvider>
    );
  }

  return cardContent;
}

MetricCardBlock.drawsTitle = true;
