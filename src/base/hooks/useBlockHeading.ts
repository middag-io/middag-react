/**
 * What is drawn above a block: its title and its subtitle. A component that
 * draws them itself says so with `drawsTitle = true`, and gets nothing here.
 */

import { deeperHeadingLevel, useHeadingLevel, type HeadingLevel } from "@/base/utils/heading-level";
import type { BlockDescriptor } from "@/contracts/page-contract";
import { drawsOwnTitle } from "@/engine/registries";
import { renderLabel } from "@/i18n/render-label";
import { useTranslation } from "@/i18n/useTranslation";

export interface BlockHeadingText {
  title: string;
  subtitle: string;
  /** Level of the title. */
  level: HeadingLevel;
  /** Level of the first heading inside the block. */
  contentLevel: HeadingLevel;
}

/** The texts to draw above `block`: empty when there is nothing to draw. */
export function useBlockHeading(block: BlockDescriptor): BlockHeadingText {
  const { t } = useTranslation();
  const level = useHeadingLevel();
  const own = drawsOwnTitle(block.type);
  const title = own ? "" : renderLabel(block.title, t);
  const subtitle = own ? "" : renderLabel(block.subtitle, t);
  return { title, subtitle, level, contentLevel: title ? deeperHeadingLevel(level) : level };
}
