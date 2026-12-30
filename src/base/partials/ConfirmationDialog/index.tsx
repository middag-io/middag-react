/**
 * ConfirmationDialog — generic confirmation modal for actions.
 *
 * Supports two patterns:
 * 1. Confirm & Execute: simple confirmation, closes after confirm click.
 * 2. Confirm & Wait: stays open with spinner until polling resolves.
 *
 * Used by DenseTableBlock (row actions) and PageHeader (page actions).
 *
 * @see Page Builder v2 spec §Confirmation Dialogs
 */

import { useRef, type ReactElement } from "react";

import { useReturnFocus } from "@/base/hooks/useReturnFocus";
import { DialogBody } from "@/base/partials/DialogBody";
import { LoadingButton } from "@/base/partials/LoadingButton";
import { buttonPropsForIntent } from "@/base/utils/action-intent";
import type { ActionIntent } from "@/contracts/generated";
import { useTranslation } from "@/i18n/useTranslation";
import { TEST_IDS } from "@/lib/test-ids";
import { Button } from "@/primitives/reui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/primitives/reui/dialog";

function Spinner({ className }: { className?: string }): ReactElement {
  return (
    <svg
      className={`animate-spin ${className ?? ""}`}
      xmlns="http://www.w3.org/2000/svg"
      fill="none"
      viewBox="0 0 24 24"
    >
      <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4" />
      <path
        className="opacity-75"
        fill="currentColor"
        d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4z"
      />
    </svg>
  );
}

export interface ConfirmationDialogProps {
  open: boolean;
  onClose: () => void;
  onConfirm: () => void;
  title: string;
  message: string;
  /**
   * Action intent of the confirmed action. Absent: a neutral dialog with the
   * default confirm button. Known: the confirm button is styled like that
   * action intent. Unknown: styled as danger (fail safe).
   */
  intent?: ActionIntent;
  confirmLabel?: string;
  cancelLabel?: string;
  waiting?: boolean;
  waitingMessage?: string;
}

export function ConfirmationDialog({
  open,
  onClose,
  onConfirm,
  title,
  message,
  intent,
  confirmLabel,
  cancelLabel,
  waiting = false,
  waitingMessage,
}: ConfirmationDialogProps): ReactElement {
  const { t } = useTranslation();
  const confirmProps = buttonPropsForIntent(intent, "default");
  const returnFocus = useReturnFocus(open);
  const cancelRef = useRef<HTMLButtonElement>(null);

  return (
    <Dialog
      open={open}
      onOpenChange={(isOpen) => {
        if (!isOpen && !waiting) onClose();
      }}
    >
      <DialogContent
        data-testid={TEST_IDS.confirmDialog}
        className="flex max-h-[85vh] flex-col"
        // Enter, pressed without reading, is never the answer that acts.
        onOpenAutoFocus={(event) => {
          event.preventDefault();
          cancelRef.current?.focus();
        }}
        onCloseAutoFocus={returnFocus}
      >
        <DialogHeader>
          <DialogTitle>{title}</DialogTitle>
          {/*
            Rendered as text, never as HTML.

            The message is interpolated with row data before it gets here (see
            DenseTableBlock), so it carries values this component does not
            control. Injecting it as HTML turned a row field — a saved view's
            name, a course title, anything a user can type — into live DOM.

            `whitespace-pre-line` keeps the one formatting need this actually
            had: a newline in the message still breaks the line.
          */}
        </DialogHeader>
        {/* Only the body scrolls: a long message never pushes the title or the
            buttons off screen. */}
        <DialogBody>
          <DialogDescription className="whitespace-pre-line">{message}</DialogDescription>
        </DialogBody>

        {waiting && waitingMessage && (
          <div className="text-muted-foreground flex items-center gap-2 py-2">
            <Spinner className="size-4" />
            <span className="type-body">{waitingMessage}</span>
          </div>
        )}

        <DialogFooter>
          <Button
            ref={cancelRef}
            type="button"
            variant="outline"
            onClick={onClose}
            disabled={waiting}
            data-testid={TEST_IDS.confirmDialogCancel}
          >
            {cancelLabel ?? t("middag.ui.cancel")}
          </Button>
          <LoadingButton
            type="button"
            {...confirmProps}
            onClick={onConfirm}
            loading={waiting}
            data-testid={TEST_IDS.confirmDialogConfirm}
          >
            {confirmLabel ?? t("middag.ui.confirm")}
          </LoadingButton>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
