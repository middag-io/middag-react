/** The title and the subtitle of a block, above it. */

import type { ReactElement } from "react";

import { useBlockHeading, type BlockHeadingText } from "@/base/hooks/useBlockHeading";
import { HeadingLevelProvider } from "@/base/utils/heading-level";
import type { BlockDescriptor } from "@/contracts/page-contract";
import { cn } from "@/lib/utils";
import { CardDescription, CardTitle } from "@/primitives/reui/card";

export function BlockHeading({
  title,
  subtitle,
  level,
  className,
}: Pick<BlockHeadingText, "title" | "subtitle" | "level"> & {
  className?: string;
}): ReactElement | null {
  if (!title && !subtitle) return null;
  return (
    <div data-slot="block-heading" className={cn("flex flex-col gap-1", className)}>
      {title && (
        <CardTitle role="heading" aria-level={level} className="type-body">
          {title}
        </CardTitle>
      )}
      {subtitle && <CardDescription>{subtitle}</CardDescription>}
    </div>
  );
}

/**
 * A block under its heading. The two children stay in their places with or
 * without a text, so a title that arrives in a reload does not mount the block
 * again and take away what was typed in it.
 */
export function TitledBlock({
  block,
  renderBlock,
  headingClassName,
  nameAbove,
}: {
  block: BlockDescriptor;
  renderBlock: (b: BlockDescriptor) => ReactElement | null;
  headingClassName?: string;
  /** The name already shown over the block: a title equal to it is left out. */
  nameAbove?: string;
}): ReactElement {
  const heading = useBlockHeading(block, nameAbove);
  return (
    <>
      <BlockHeading {...heading} className={cn("mb-3", headingClassName)} />
      <HeadingLevelProvider level={heading.contentLevel}>{renderBlock(block)}</HeadingLevelProvider>
    </>
  );
}
