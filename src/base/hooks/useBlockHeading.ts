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

const sameName = (a: string, b: string) =>
  a.trim().toLocaleLowerCase() === b.trim().toLocaleLowerCase();

/**
 * The texts to draw above `block`: empty when there is nothing to draw.
 * `nameAbove` is a name already on the screen over the block, such as the one of
 * its tab: a title equal to it is not drawn again.
 */
export function useBlockHeading(block: BlockDescriptor, nameAbove = ""): BlockHeadingText {
  const { t } = useTranslation();
  const level = useHeadingLevel();
  const own = drawsOwnTitle(block.type);
  const written = own ? "" : renderLabel(block.title, t);
  const title = sameName(written, nameAbove) ? "" : written;
  const subtitle = own ? "" : renderLabel(block.subtitle, t);
  return { title, subtitle, level, contentLevel: title ? deeperHeadingLevel(level) : level };
}
