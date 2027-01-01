/**
 * DashboardLayout — renders the `dashboard` template from page-contract.
 *
 * Regions: metrics (full-width grid row), header?, content, aside? (optional).
 *
 * Metrics renders blocks in a grid (no per-block padding).
 * Content and aside render blocks directly — blocks are self-describing.
 */

import type { ReactElement } from "react";

import { useBlockHeading } from "@/base/hooks/useBlockHeading";
import { BlockHeading, TitledBlock } from "@/base/partials/BlockHeading";
import { StatRow } from "@/base/partials/StatRow";
import { HeadingLevelProvider } from "@/base/utils/heading-level";
import type { BlockDescriptor } from "@/contracts/page-contract";
import { drawsOwnTitle, type LayoutProps } from "@/engine/registries";
import { blockTestId } from "@/lib/test-ids";
import { Card, CardContent, CardHeader } from "@/primitives/reui/card";

function BlockCard({
  block,
  renderBlock,
}: {
  block: BlockDescriptor;
  renderBlock: (b: BlockDescriptor) => ReactElement | null;
}): ReactElement {
  const heading = useBlockHeading(block);
  return (
    <Card data-testid={blockTestId(block.key)}>
      {(heading.title || heading.subtitle) && (
        <CardHeader>
          <BlockHeading {...heading} />
        </CardHeader>
      )}
      <CardContent>
        <HeadingLevelProvider level={heading.contentLevel}>
          {renderBlock(block)}
        </HeadingLevelProvider>
      </CardContent>
    </Card>
  );
}

/**
 * Content-to-aside ratio, by name.
 *
 * Both tracks are wrapped in `minmax(0, …)`. Without it a grid track refuses to
 * shrink below the intrinsic minimum of its content, so one wide child — a table
 * with many columns is the usual one — takes more than its share and pushes the
 * aside past the right edge of the window, with no horizontal scrollbar to reach
 * it. `minmax(0, …)` lets the content column shrink and scroll internally
 * instead, which keeps the aside on screen at every width.
 */
const ASIDE_RATIO = {
  default: "lg:grid-cols-[minmax(0,3fr)_minmax(0,1fr)]",
  narrow: "lg:grid-cols-[minmax(0,4fr)_minmax(0,1fr)]",
  wide: "lg:grid-cols-[minmax(0,2fr)_minmax(0,1fr)]",
} as const;

type AsideWidth = keyof typeof ASIDE_RATIO;

export function DashboardLayout({ layout, renderBlock }: LayoutProps): ReactElement {
  const { regions } = layout;
  const metricsBlocks = regions.metrics ?? [];
  const headerBlocks = regions.header ?? [];
  const contentBlocks = regions.content ?? [];
  const asideBlocks = regions.aside ?? [];
  const hasAside = asideBlocks.length > 0;
  // With a title in the row, a number that is a link fills its cell too, so the
  // cards stay aligned. Without one the row is as it was.
  const titledRow = metricsBlocks.some((block) => block.title || block.subtitle);

  // A page whose aside holds a short list of facets wants less room than one
  // holding a chart. The contract carries a name rather than a length so the
  // scale stays the layout's to decide, and an unknown value falls back instead
  // of producing a class Tailwind never generated.
  const asideWidth = (layout.meta as { asideWidth?: string } | undefined)?.asideWidth;
  const ratio = ASIDE_RATIO[asideWidth as AsideWidth] ?? ASIDE_RATIO.default;

  return (
    <div className="bg-muted/50 -mx-[var(--content-padding,0px)] mt-2 -mb-6 flex flex-col gap-6 px-[var(--content-padding,1.5rem)] py-6">
      {/* Header */}
      {headerBlocks.length > 0 && (
        <div className="space-y-4">
          {headerBlocks.map((block) => (
            <div key={block.key} data-testid={blockTestId(block.key)}>
              <TitledBlock block={block} renderBlock={renderBlock} />
            </div>
          ))}
        </div>
      )}

      {/* Unified grid — metrics inside content column, aside aligned from top */}
      <div className={hasAside ? `grid grid-cols-1 gap-6 ${ratio}` : "grid grid-cols-1 gap-6"}>
        <div className="space-y-6">
          {metricsBlocks.length > 0 && (
            <div
              className={titledRow ? "[&>*>a]:flex [&>*>a]:flex-col [&>*>a>*]:flex-1" : undefined}
            >
              <StatRow columns={metricsBlocks.length <= 3 ? 3 : 4}>
                {metricsBlocks.map((block) =>
                  // A block with its own title is the cell of the grid, so the
                  // cards of the row stay aligned.
                  drawsOwnTitle(block.type) ? (
                    <TitledBlock key={block.key} block={block} renderBlock={renderBlock} />
                  ) : (
                    <div key={block.key} className="flex flex-col *:last:flex-1">
                      <TitledBlock block={block} renderBlock={renderBlock} />
                    </div>
                  ),
                )}
              </StatRow>
            </div>
          )}
          {contentBlocks.map((block) => (
            <BlockCard key={block.key} block={block} renderBlock={renderBlock} />
          ))}
        </div>
        {hasAside && (
          <aside className="space-y-6">
            {asideBlocks.map((block) => (
              <BlockCard key={block.key} block={block} renderBlock={renderBlock} />
            ))}
          </aside>
        )}
      </div>
    </div>
  );
}
