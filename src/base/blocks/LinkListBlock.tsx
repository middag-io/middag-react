/**
 * LinkListBlock — vertical list of links with icon, label, and description.
 *
 * Items with href: null are hidden. An address of the app opens without leaving
 * it, one marked as external opens in a new tab, and one that the page does not
 * allow is only text.
 */

import type { ReactElement } from "react";
import { ArrowUpRight01Icon } from "@hugeicons/core-free-icons";
import { HugeiconsIcon, type IconSvgElement } from "@hugeicons/react";

import { TruncatedText } from "@/base/partials/TruncatedText";
import { getIcon } from "@/base/utils/icons";
import type { LinkListBlockData } from "@/contracts/block-data";
import { PageLink, usePageLinks } from "@/engine/PageLinks";
import type { BlockProps } from "@/engine/registries";
import { renderLabel } from "@/i18n/render-label";
import { useTranslation } from "@/i18n/useTranslation";
import { cn } from "@/lib/utils";

export function LinkListBlock({ block }: BlockProps<LinkListBlockData>): ReactElement {
  const { t } = useTranslation();
  const { placeOf } = usePageLinks();
  const { items } = block.data;
  const { meta } = block;
  const borderless = (meta as Record<string, unknown> | undefined)?.borderless === true;
  /**
   * Tighter rows, for a list that is a control rather than a destination.
   *
   * The default padding suits a handful of navigation links. A facet list runs
   * to a dozen entries of one short line each, and at three rems apiece it
   * outgrows the column it sits in.
   */
  const dense = (meta as Record<string, unknown> | undefined)?.dense === true;
  const visible = items.filter((item) => item.href != null);

  if (visible.length === 0) {
    return <></>;
  }

  return (
    <div
      className={cn(borderless ? "space-y-0.5" : "divide-border rounded-medium divide-y border")}
    >
      {visible.map((item, index) => {
        const opens = placeOf(item.href) !== null;
        const key = `${item.href}-${index}`;
        const row = {
          className: cn(
            "flex gap-3 transition-colors",
            // Centred while dense: with one line of text the row reads as a
            // control, and top-alignment leaves the count sitting high.
            dense ? "items-center px-3 py-1.5" : "items-start px-4 py-3",
            opens && "hover:bg-accent/50",
            borderless && "rounded-small",
            item.active && "bg-accent text-accent-foreground font-medium",
          ),
          "aria-current": item.active ? ("true" as const) : undefined,
        };
        const content = (
          <>
            {item.icon && (
              <HugeiconsIcon
                icon={getIcon(item.icon) as unknown as IconSvgElement}
                className="text-muted-foreground icon-md mt-0.5"
              />
            )}
            <div className="min-w-0 flex-1">
              <TruncatedText className={cn("type-body block", !dense && "font-medium")}>
                {renderLabel(item.label, t)}
              </TruncatedText>
              {item.description && (
                <p className="text-muted-foreground type-body-sm">
                  {renderLabel(item.description, t)}
                </p>
              )}
            </div>
            {/* Pinned right, muted, and never squeezed — the label truncates first. */}
            {item.trailing && (
              <span className="text-muted-foreground type-body-sm shrink-0 tabular-nums">
                {item.trailing}
              </span>
            )}
            {item.external && opens && (
              <HugeiconsIcon
                icon={ArrowUpRight01Icon as unknown as IconSvgElement}
                className="text-muted-foreground icon-xs mt-0.5"
              />
            )}
          </>
        );
        return opens ? (
          <PageLink
            key={key}
            href={item.href}
            target={item.external ? "_blank" : undefined}
            {...row}
          >
            {content}
          </PageLink>
        ) : (
          <div key={key} {...row}>
            {content}
          </div>
        );
      })}
    </div>
  );
}
