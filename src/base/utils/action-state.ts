/**
 * What the server said of an action of a record: a fixed `disabled` or
 * `loading`, and the conditions that look at the record. The table and the cards
 * read it here, so they never disagree.
 */

import { evaluateCondition } from "@/base/utils/conditions";
import type { FormCondition } from "@/contracts/block-data";
import type { ConditionalAction } from "@/contracts/generated";

export type StatedAction = Pick<
  ConditionalAction,
  "disabled" | "loading" | "visibleWhen" | "disabledWhen" | "loadingWhen" | "disabledReasonField"
>;

export interface ActionState {
  hidden: boolean;
  loading: boolean;
  /** Also while it is loading, so that nobody sends it twice. */
  disabled: boolean;
  /** Why it is disabled, in the words of the record. */
  reason?: string;
}

export function actionStateOf(action: StatedAction, record: Record<string, unknown>): ActionState {
  const holds = (condition: FormCondition | undefined) =>
    condition !== undefined && evaluateCondition(condition, record);
  const loading = action.loading === true || holds(action.loadingWhen);
  return {
    hidden: action.visibleWhen !== undefined && !holds(action.visibleWhen),
    loading,
    disabled: loading || action.disabled === true || holds(action.disabledWhen),
    reason: action.disabledReasonField
      ? String(record[action.disabledReasonField] ?? "") || undefined
      : undefined,
  };
}
