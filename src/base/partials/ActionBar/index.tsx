/**
 * ActionBar — bulk action toolbar for selected rows.
 *
 * Shows selected count + bulk action buttons. Dangerous actions require confirmation
 * via the unified ConfirmationDialog.
 */

import { useState, type ReactElement } from "react";

import { useMayStillRun } from "@/base/hooks/useMayStillRun";
import { ConfirmationDialog } from "@/base/partials/ConfirmationDialog";
import { buttonPropsForIntent } from "@/base/utils/action-intent";
import { questionOf } from "@/base/utils/question-of";
import type { ExecutableAction } from "@/contracts/block-data";
import { renderLabel } from "@/i18n/render-label";
import { useTranslation } from "@/i18n/useTranslation";
import { actionTestId } from "@/lib/test-ids";
import { Button } from "@/primitives/reui/button";
import { Spinner } from "@/primitives/reui/spinner";

export interface ActionBarProps {
  selectedCount: number;
  totalCount: number;
  actions: ExecutableAction[];
  onAction: (actionId: string) => void;
  onSelectAll?: () => void;
  isLoading?: boolean;
}

export function ActionBar({
  selectedCount,
  totalCount,
  actions,
  onAction,
  onSelectAll,
  isLoading,
}: ActionBarProps): ReactElement {
  const { t } = useTranslation();
  const mayStillRun = useMayStillRun();
  const [confirmAction, setConfirmAction] = useState<ExecutableAction | null>(null);

  const handleAction = (action: ExecutableAction) => {
    if (action.confirmation) {
      setConfirmAction(action);
    } else {
      onAction(action.id);
    }
  };

  const question = confirmAction?.confirmation
    ? questionOf(confirmAction.confirmation, t, { count: selectedCount })
    : undefined;
  const bulkMessage = confirmAction
    ? question?.message ||
      t("middag.ui.actionbar.confirm_bulk", {
        label: renderLabel(confirmAction.label, t),
        total: selectedCount,
        items: t("middag.ui.actionbar.item", { count: selectedCount }),
      })
    : "";

  return (
    <>
      <div
        className="flex items-center gap-3"
        role="toolbar"
        aria-label={t("middag.ui.actionbar.label")}
      >
        <span className="type-body font-medium" role="status" aria-live="polite">
          {t("middag.ui.actionbar.selected", { count: selectedCount })}
        </span>

        {totalCount > selectedCount && onSelectAll && (
          <button onClick={onSelectAll} className="text-primary type-body-sm hover:underline">
            {t("middag.ui.actionbar.select_all", { total: totalCount })}
          </button>
        )}

        {actions.map((action) => (
          <Button
            key={action.id}
            data-testid={actionTestId(action.id)}
            {...buttonPropsForIntent(action.intent, "outline")}
            defaultSize="sm"
            onClick={() => handleAction(action)}
            disabled={isLoading || action.disabled || action.loading}
          >
            {action.loading && <Spinner className="icon-sm mr-1.5" />}
            {renderLabel(action.label, t)}
          </Button>
        ))}
      </div>

      {confirmAction && (
        <ConfirmationDialog
          open={!!confirmAction}
          onClose={() => setConfirmAction(null)}
          onConfirm={() => {
            const now = actions.find(({ id }) => id === confirmAction.id);
            if (mayStillRun(now, {})) onAction(confirmAction.id);
            setConfirmAction(null);
          }}
          // Absent confirmation intent: a neutral dialog, as everywhere else.
          {...question}
          title={question?.title || renderLabel(confirmAction.label, t)}
          message={bulkMessage}
        />
      )}
    </>
  );
}
