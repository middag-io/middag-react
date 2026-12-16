/**
 * panelRecordOf — which record a `panel` action opens (UI-006).
 *
 * One helper for every surface that draws an action, so the answer cannot
 * drift between a table row, a card, a detail panel section, an action grid
 * item and a page action. The order is the one the decision record fixes:
 *
 * 1. the record the target names, on any surface;
 * 2. otherwise the identity of the surface that drew the action — the row key
 *    of a `dense_table` row (`meta.rowKey`, `id` when absent) or the `id` of a
 *    `card_grid` card;
 * 3. otherwise none, and the panel opens as a fixed resource.
 *
 * A surface with no identity of its own — a page action, an action grid item,
 * a detail panel section — simply passes `undefined` and gets the first or the
 * third answer. That is the whole reason this is a function and not an
 * expression repeated five times: the third answer used to be a refusal in
 * some surfaces and an empty opening in others.
 */

import type { PanelSource, ResolvedActionTarget } from "./resolve-action-target";

/** The record a panel opens: an id, and the entity type when the wire says it. */
export interface PanelRecord {
  /**
   * The entity type, from `target.entity.type`. Absent when the record came
   * from the surface, which knows an id and not what it is. The panel carries
   * it to its diagnostics; the client never routes by it.
   */
  type?: string;
  id: string | number;
}

/**
 * The record of this opening, or `null` for a fixed resource.
 *
 * `surfaceId` is what the surface knows: a row key, a card id. `null` and
 * `undefined` both mean "this surface has no record", and so does a value that
 * is neither a string nor a number — a row whose key field is missing arrives
 * as `undefined`, and opening the panel on `"undefined"` would fetch a URL
 * that cannot exist.
 */
export function panelRecordOf(
  target: ResolvedActionTarget,
  surfaceId?: unknown,
): PanelRecord | null {
  if (target.entity) return { type: target.entity.type, id: target.entity.id };

  if (typeof surfaceId === "string" && surfaceId !== "") return { id: surfaceId };
  if (typeof surfaceId === "number" && Number.isFinite(surfaceId)) return { id: surfaceId };

  return null;
}

/**
 * `{field}` interpolation of a target's own URLs on a row or card surface, the
 * same the `link` and `request` targets get there — except `{id}`, which is
 * not a row field. `{id}` names the record of the opening, and the panel fills
 * it when it fetches, after this. Letting the generic interpolation have it
 * would replace it with the row's `id` column, which is a different value
 * whenever the target names another record, and with an empty string on a row
 * that has no `id` column at all.
 */
export function panelSourceForRow(
  source: PanelSource | undefined,
  row: Record<string, unknown>,
): PanelSource | undefined {
  if (!source) return undefined;

  const fill = (template: string): string =>
    template.replace(/\{(\w+)\}/g, (match, key: string) =>
      key === "id" ? match : String(row[key] ?? ""),
    );

  return {
    endpoint: fill(source.endpoint),
    ...(source.submitEndpoint !== undefined ? { submitEndpoint: fill(source.submitEndpoint) } : {}),
    ...(source.submitMethod !== undefined ? { submitMethod: source.submitMethod } : {}),
  };
}
