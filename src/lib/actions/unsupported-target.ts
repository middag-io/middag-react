/**
 * Dev diagnostic for an action target the surface that drew it cannot carry
 * out.
 *
 * `modal` and `panel` resolve to an empty url: they carry no destination. A
 * kind the client does not know — `route`, which the host resolves to a URL
 * before it reaches the wire — falls through to the legacy flat shape and
 * resolves to an empty link, losing the kind that was asked for. Every
 * executor guards on the empty url and returns, so the button renders, is
 * clickable and does nothing. Without a word in the console that is
 * indistinguishable from a broken server, and it is the hardest kind of
 * contract bug to find.
 */

import type { ResolvedActionTarget } from "./resolve-action-target";

/** Where the action was drawn, named as the reader of the console sees it. */
export type ActionSurface =
  | "a page action"
  | "an action grid item"
  | "a table row action"
  | "a table bulk action"
  | "a table save-view action"
  | "a detail panel action"
  | "a card action";

const WHY: Record<string, string> = {
  modal: "this surface does not open a modal yet",
  // Since UI-006 the record is no longer the obstacle: the target can name it,
  // and a panel with no record is a fixed resource. What is left is a page with
  // no panel to open at all, or a surface that cannot be about one record.
  panel:
    "the page mounts no editable panel: it ships no `editablePanel` config and the action " +
    "carries no `endpoint` of its own",
  route: "the host resolves a route to a URL and sends a link; the client has no resolver",
};

/**
 * Warn, in dev only, that an action did nothing. Statically dead-code
 * eliminated in the production lib build, as the registry diagnostics are, so
 * nothing ships in dist-lib.
 */
export function warnUnsupportedActionTarget(
  target: ResolvedActionTarget,
  context: {
    actionId: string;
    surface: ActionSurface;
    requestedKind?: string;
    /** A reason this surface knows better than the table above. */
    why?: string;
  },
): void {
  if (!import.meta.env.DEV) return;

  // A kind the resolver does not know never reaches `target.kind`: it falls
  // through to the legacy shape and arrives here as an empty link. Name what
  // the wire asked for, not what the resolver settled on.
  const kind = context.requestedKind ?? target.kind;
  const why = context.why ?? WHY[kind] ?? "the target carries no destination";
  console.warn(
    `[@middag-io/react] Action "${context.actionId}" did nothing: its "${kind}" ` +
      `target is not carried out by ${context.surface} — ${why}. ` +
      "Docs: https://ui-docs.middag.io/reference/blocks",
  );
}
