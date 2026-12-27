/**
 * The navigation target of an action, as the blocks accept it on the wire.
 * `resolveActionTarget` (lib/actions) turns it into one shape.
 */

import type { Label, Size } from "@/contracts/generated";

/** HTTP method, including PATCH (php-ui HttpMethod). */
export type ResolvedActionMethod = "get" | "post" | "put" | "patch" | "delete";

/**
 * Discriminated target kind — mirror of php-ui ActionTargetKind, plus the free
 * `panel` kind that opens the editable-panel side drawer for the acting row.
 *
 * There is no `route` kind: the host resolves a named route to a URL while it
 * builds the page, so a route reaches the client as a plain `link`.
 *
 * `modal` is the one target that carries content instead of a destination: the
 * reader stays where they are and the body renders from blocks. See
 * `ContentDialog`.
 */
export type ActionTargetKind = "link" | "request" | "panel" | "modal";

/**
 * Canonical discriminated target (php-ui ActionTarget VO). Defined locally for the
 * Phase-0 compatibility window; replaced by the generated contracts type in Phase 2.
 */
export interface ActionTargetInput {
  kind: ActionTargetKind;
  /** kind=link: destination URL. */
  href?: string;
  /** kind=link: open as external / new tab. */
  external?: boolean;
  /**
   * kind=request: request endpoint URL. kind=panel: the GET URL of this
   * panel's form, resolved by the server; when it is present the target is the
   * source of the opening and the page `editablePanel` gives only its width.
   */
  endpoint?: string;
  /** kind=request: HTTP method. */
  method?: ResolvedActionMethod;
  /**
   * kind=panel: the record this panel opens. The client takes the record from
   * here first, then from the identity of the surface that drew the action,
   * and otherwise opens the panel with no record (UI-006).
   */
  entity?: { type: string; id: string | number };
  /** kind=panel: save URL of the opening. Defaults to `endpoint`. */
  submitEndpoint?: string;
  /** kind=panel: save method of the opening. Defaults to `post`. */
  submitMethod?: "post" | "put" | "patch";
  /** kind=modal: body of the modal, as block descriptors. */
  blocks?: unknown[];
  /** kind=modal: heading. */
  title?: Label;
  /** kind=modal or kind=panel: width hint (open vocabulary). */
  size?: Size;
}
