/**
 * The question before an action, in the language of the person.
 *
 * `{field}` in the title, the message and the two buttons is a value of the
 * record that the action is about, and `{count}` is how many were selected. A
 * field that the record does not have is empty. With no record, as in an action
 * of the page, the text stays as it was written.
 */

import type { TFunction } from "i18next";

import type { ActionConfirmation } from "@/contracts/block-data";
import type { ActionIntent } from "@/contracts/generated";
import { renderLabel } from "@/i18n/render-label";

import { interpolate } from "./interpolate";

export interface Question {
  title: string;
  message: string;
  intent?: ActionIntent;
  confirmLabel?: string;
  cancelLabel?: string;
  waitingMessage?: string;
}

export function questionOf(
  confirmation: ActionConfirmation,
  t: TFunction,
  record?: Record<string, unknown>,
): Question {
  const read = (label: Parameters<typeof renderLabel>[0]) => {
    const text = renderLabel(label, t);
    return record ? interpolate(text, record) : text;
  };
  return {
    title: read(confirmation.title),
    message: read(confirmation.message),
    intent: confirmation.intent,
    confirmLabel: read(confirmation.confirmLabel) || undefined,
    cancelLabel: read(confirmation.cancelLabel) || undefined,
    waitingMessage: read(confirmation.waitingMessage) || undefined,
  };
}
