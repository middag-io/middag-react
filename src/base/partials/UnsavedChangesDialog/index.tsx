import type { ReactElement } from "react";

import type { UnsavedChanges } from "@/base/hooks/useUnsavedChanges";
import { ConfirmationDialog } from "@/base/partials/ConfirmationDialog";
import { useTranslation } from "@/i18n/useTranslation";

export interface UnsavedChangesDialogProps {
  unsaved: UnsavedChanges;
}

/** The question of a form before what was typed is lost. */
export function UnsavedChangesDialog({ unsaved }: UnsavedChangesDialogProps): ReactElement {
  const { t } = useTranslation();
  const { open, stay, agree } = unsaved.question;
  return (
    <ConfirmationDialog
      open={open}
      onClose={stay}
      onConfirm={agree}
      intent="danger"
      title={t("middag.ui.form.dirty_title")}
      message={t("middag.ui.form.dirty_message")}
      confirmLabel={t("middag.ui.form.dirty_leave")}
    />
  );
}
