/**
 * resolveActionTarget — turns the `target` of an action (the canonical
 * `ActionTarget` of the page contract) into the one shape every surface runs.
 *
 * NOTE: `url` may contain `{placeholder}` tokens (DenseTable interpolates them per
 * row). This helper does NOT interpolate — callers interpolate `resolved.url`.
 */

import type { ActionTarget, HttpMethod, Label, Size } from "@/contracts/generated";

/** The kind of a target. */
export type ActionTargetKind = ActionTarget["kind"];

/** Any action this helper can resolve. */
export interface ResolvableAction {
  target?: ActionTarget;
}

/** Normalized navigation target. */
export interface ResolvedActionTarget {
  kind: ActionTargetKind;
  /**
   * Destination URL for `link` and `request` kinds. Empty string for `panel` and
   * `modal`, which carry no destination. May contain `{placeholder}` tokens —
   * callers interpolate per row.
   */
  url: string;
  /** HTTP method. "get" for a link, the request method otherwise. */
  method: HttpMethod;
  /** Whether the link points outside the app. */
  external: boolean;
  /** kind=modal: body of the modal, as block descriptors. */
  blocks?: unknown[];
  /** kind=modal: heading, unresolved — the caller renders the label. */
  title?: Label;
  /** kind=modal or kind=panel: width hint (open vocabulary). */
  size?: Size;
  /** kind=panel: the record the target names, when it names one. */
  entity?: { type: string; id: string | number };
  /**
   * kind=panel: the URLs the target carries, when it carries them. All or
   * nothing: with them the opening ignores the page `editablePanel` apart from
   * its width; without them the page config is the source.
   */
  source?: PanelSource;
}

/** The URLs of one panel opening, when the action carries them itself. */
export interface PanelSource {
  /** GET URL of the form. */
  endpoint: string;
  /** Save URL. Defaults to `endpoint`. */
  submitEndpoint?: string;
  /** Save method. Defaults to `post`. */
  submitMethod?: "post" | "put" | "patch";
}

function normalizeMethod(method: string | undefined): HttpMethod {
  switch (method) {
    case "get":
    case "post":
    case "put":
    case "patch":
    case "delete":
      return method;
    default:
      return "post";
  }
}

/**
 * Resolve the `target` of an action. An action with none, or with a kind the
 * client does not know, resolves to a link with an empty url, which every
 * surface refuses.
 */
export function resolveActionTarget(action: ResolvableAction): ResolvedActionTarget {
  const target = action.target;

  if (target) {
    switch (target.kind) {
      case "link":
        return {
          kind: "link",
          url: target.href ?? "",
          method: "get",
          external: target.external ?? false,
        };
      case "request":
        return {
          kind: "request",
          url: target.endpoint ?? "",
          method: normalizeMethod(target.method),
          external: false,
        };
      case "panel":
        // `url` stays empty: a panel is not a destination, and every executor
        // guards on the empty url. Its own URLs, when it has them, travel in
        // `source`, which the provider reads per opening — the page
        // `editablePanel` is the source only when the target carries none.
        return {
          kind: "panel",
          url: "",
          method: "get",
          external: false,
          ...(target.size !== undefined ? { size: target.size } : {}),
          ...(target.entity ? { entity: target.entity } : {}),
          ...(target.endpoint
            ? {
                source: {
                  endpoint: target.endpoint,
                  ...(target.submitEndpoint !== undefined
                    ? { submitEndpoint: target.submitEndpoint }
                    : {}),
                  ...(target.submitMethod !== undefined
                    ? { submitMethod: target.submitMethod }
                    : {}),
                },
              }
            : {}),
        };
      case "modal":
        // Content, not a destination: nothing to navigate to, so no URL. The
        // body travels on the target and the caller renders it in a dialog.
        return {
          kind: "modal",
          url: "",
          method: "get",
          external: false,
          blocks: target.blocks ?? [],
          title: target.title,
          size: target.size,
        };
    }
  }

  return { kind: "link", url: "", method: "get", external: false };
}

/** True when the target is navigation: a GET link, in-app or external. */
export function isNavigationTarget(target: ResolvedActionTarget): boolean {
  return target.kind === "link";
}
