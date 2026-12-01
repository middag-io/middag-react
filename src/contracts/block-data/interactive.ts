/**
 * Interactive block types — blocks with user interaction beyond read-only display.
 *
 * Community tier: ActionGrid + Tabs, GENERATED from middag-php-ui and re-exported
 * under the stable public names. The extended interactive blocks ship as
 * generated types in their own package.
 */

import type {
  ActionGridBlockData as WireActionGridBlockData,
  ActionGridItem as WireActionGridItem,
} from "@/contracts/generated";
import type { ActionTargetInput } from "@/lib/actions/resolve-action-target";

import type { ActionConfirmation } from "./actions";

export type { TabsBlockData } from "@/contracts/generated";

/**
 * A card in the action grid: the generated wire item (the canonical Action plus
 * `title` and `description`) with the client confirmation overlay.
 *
 * `target` is widened to the local {@link ActionTargetInput} for the `modal`
 * kind, which carries blocks instead of a destination. The kind exists in
 * middag-php-ui (ActionTarget::modal) but not yet in the mirrored schema this
 * package generates from, so the firewall leads the generated type for one
 * release — the same transitional seam `resolve-action-target` already is. When
 * the next mirror lands, drop the override and the generated union covers it.
 */
export interface ActionGridItem extends Omit<WireActionGridItem, "confirmation" | "target"> {
  confirmation?: ActionConfirmation;
  target: ActionTargetInput;
}

/** The generated action-grid payload, with the overlaid items. */
export type ActionGridBlockData = Omit<WireActionGridBlockData, "items"> & {
  items: ActionGridItem[];
};
