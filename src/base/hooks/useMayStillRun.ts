/**
 * useMayStillRun — looks at an action again when the person answers the question
 * before it. The page may have been updated behind the dialog, and the action
 * may be disabled, running or gone by now. The person hears why nothing was sent.
 */

import { useCallback } from "react";
import { toast } from "sonner";

import { actionStateOf, type StatedAction } from "@/base/utils/action-state";
import { useTranslation } from "@/i18n/useTranslation";

/**
 * @returns whether to send: the action and the record have to be the ones of
 *   the page now, and undefined when the page does not have them any more
 */
export function useMayStillRun(): (
  action: StatedAction | undefined,
  record: Record<string, unknown> | undefined,
) => boolean {
  const { t } = useTranslation();
  return useCallback(
    (action, record) => {
      const state = action && record ? actionStateOf(action, record) : undefined;
      if (state && !state.hidden && !state.disabled) return true;
      toast.warning(t(state?.loading ? "middag.ui.action.running" : "middag.ui.action.changed"), {
        description: state?.hidden ? undefined : state?.reason,
      });
      return false;
    },
    [t],
  );
}
