/**
 * Actions — the canonical `Action` (id, label, target, intent, confirmation,
 * capability) is generated into `@/contracts/generated`. React adds the polling
 * fields of a confirmation, and the row-level conditions used by DenseTable.
 */

import type { Confirmation, Action as WireAction } from "@/contracts/generated";

import type { FormCondition } from "./shared";

// ── Canonical enums (re-exported under the firewall names) ───────────────────

/** Semantic intent for action buttons (8 canonical values, php-ui parity). */
export type { ActionIntent } from "@/contracts/generated";

/** Where an action goes, and the HTTP method of a request. */
export type { ActionTarget, HttpMethod } from "@/contracts/generated";

// ── Confirmation ─────────────────────────────────────────────────────────

/**
 * Confirmation dialog shown before executing an action. Canonical `Confirmation`
 * (title, message, optional `intent`, labels) plus polling-aware fields.
 *
 * `intent` is the ActionIntent of the confirmed action: absent means a neutral
 * dialog, a known intent styles the confirm button like that action, and an
 * unknown intent is treated as danger.
 */
export interface ActionConfirmation extends Confirmation {
  /** Keep the dialog open until a polling cycle resolves. */
  waitForPolling?: boolean;
  /** Message shown while waiting for polling. */
  waitingMessage?: string;
}

// ── Canonical Action ─────────────────────────────────────────────────────

/**
 * Canonical action: a discriminated `target`, a semantic `intent`, an
 * i18n-aware `label`, optional confirmation and capability gate.
 */
export interface Action extends Omit<WireAction, "confirmation"> {
  /** Confirmation dialog. */
  confirmation?: ActionConfirmation;
}

/**
 * Conditional action — row-level action with per-row visibility, disabled, and
 * loading state. Used by DenseTable where conditions evaluate against each row.
 */
export interface ConditionalAction extends Action {
  /** Row action display variant. */
  variant?: "icon" | "button";
  /** Show this action only when condition is met (evaluated per row). */
  visibleWhen?: FormCondition;
  /** Disable this action when condition is met (evaluated per row). */
  disabledWhen?: FormCondition;
  /** Show loading spinner when condition is met (evaluated per row). */
  loadingWhen?: FormCondition;
  /** Field name in row data containing a tooltip reason when disabled. */
  disabledReasonField?: string;
}
