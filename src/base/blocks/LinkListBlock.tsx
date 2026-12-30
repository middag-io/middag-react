/**
 * LinkListBlock — vertical list of links with icon, label, and description.
 *
 * Items with href: null are hidden. Internal destinations navigate through
 * the transport; external links stay plain anchors and open in a new tab.
 */

import type { ReactElement } from "react";
import { ArrowUpRight01Icon } from "@hugeicons/core-free-icons";
import { HugeiconsIcon, type IconSvgElement } from "@hugeicons/react";

import { TruncatedText } from "@/base/partials/TruncatedText";
import { getIcon } from "@/base/utils/icons";
import type { LinkListBlockData } from "@/contracts/block-data";
import type { BlockProps } from "@/engine/registries";
import { renderLabel } from "@/i18n/render-label";
import { useTranslation } from "@/i18n/useTranslation";
import { Link } from "@/lib/transport-react";
import { cn } from "@/lib/utils";

export function LinkListBlock({ block }: BlockProps<LinkListBlockData>): ReactElement {
  const { t } = useTranslation();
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
        // Internal destinations go through the transport so the page swaps instead of
        // reloading; a raw anchor threw away the whole document — and with it the
        // scroll position and every bit of client state — to move one link away.
        // External ones stay anchors: the transport would try to render the response as
        // a page.
        const Anchor = item.external ? "a" : Link;
        return (
          <Anchor
            key={`${item.href}-${index}`}
            href={item.href!}
            target={item.external ? "_blank" : undefined}
            rel={item.external ? "noopener noreferrer" : undefined}
            className={cn(
              "flex gap-3 transition-colors",
              // Centred while dense: with one line of text the row reads as a
              // control, and top-alignment leaves the count sitting high.
              dense ? "items-center px-3 py-1.5" : "items-start px-4 py-3",
              borderless ? "hover:bg-accent/50 rounded-small" : "hover:bg-accent/50",
              item.active && "bg-accent text-accent-foreground font-medium",
            )}
            aria-current={item.active ? "true" : undefined}
          >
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
            {item.external && (
              <HugeiconsIcon
                icon={ArrowUpRight01Icon as unknown as IconSvgElement}
                className="text-muted-foreground icon-xs mt-0.5"
              />
            )}
          </Anchor>
        );
      })}
    </div>
  );
}
