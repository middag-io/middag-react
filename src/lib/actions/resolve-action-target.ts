/**
 * resolveActionTarget — normalizes an action's navigation target into a single
 * shape that both the legacy flat contract (href + method on the action) and the
 * canonical php-ui v0.5.0 contract (discriminated `target: ActionTarget`) collapse to.
 *
 * Phase-0 adapter seam: block components route every navigation/request through this
 * helper instead of reading `action.href` / `action.method` inline, so the later
 * structural flip to the canonical Action shape is a type-only change with no
 * per-call-site churn.
 *
 * Transitional: the local `ActionTargetInput` / `ResolvableAction` types are replaced
 * by the generated contracts types in Phase 2. Until then this reads BOTH shapes.
 *
 * NOTE: `url` may contain `{placeholder}` tokens (DenseTable interpolates them per
 * row). This helper does NOT interpolate — callers interpolate `resolved.url`.
 */

import type {
  ActionTargetInput,
  ActionTargetKind,
  ResolvedActionMethod,
} from "@/contracts/action-target";
import type { Label, Size } from "@/contracts/generated";

export type { ActionTargetInput, ActionTargetKind, ResolvedActionMethod };

/**
 * Any action this helper can resolve: carries either a canonical `target` (new) or
 * legacy flat `href` + `method` fields (current), or both during the migration.
 */
export interface ResolvableAction {
  href?: string;
  method?: string;
  target?: ActionTargetInput;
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
  method: ResolvedActionMethod;
  /** Whether the link points outside the app. */
  external: boolean;
  /** kind=modal: body of the modal, as block descriptors. */
  blocks?: unknown[];
  /** kind=modal: heading, unresolved — the caller renders the label. */
  title?: Label;
  /** kind=modal or kind=panel: width hint (open vocabulary). */
  size?: Size;
  /** kind=panel: the record the target names, when it names one (UI-006). */
  entity?: { type: string; id: string | number };
  /**
   * kind=panel: the URLs the target carries, when it carries them. All or
   * nothing: with them the opening ignores the page `editablePanel` apart from
   * its width; without them that descriptor is the source, as before.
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

function normalizeMethod(
  method: string | undefined,
  fallback: ResolvedActionMethod,
): ResolvedActionMethod {
  switch (method) {
    case "get":
    case "post":
    case "put":
    case "patch":
    case "delete":
      return method;
    default:
      return fallback;
  }
}

/**
 * Resolve an action (legacy flat or canonical `target`) to a normalized target.
 *
 * Resolution order: a canonical `target` wins when present; otherwise the legacy
 * flat `href` + `method` are read and the kind is derived from the method
 * (`get` → link, anything else → request).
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
          url: target.endpoint ?? target.href ?? "",
          method: normalizeMethod(target.method, "post"),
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

  // Legacy flat shape: derive kind from method.
  const method = normalizeMethod(action.method, "get");
  return {
    kind: method === "get" ? "link" : "request",
    url: action.href ?? "",
    method,
    external: false,
  };
}

/** True when the target is navigation: a GET link, in-app or external. */
export function isNavigationTarget(target: ResolvedActionTarget): boolean {
  return target.kind === "link";
}
