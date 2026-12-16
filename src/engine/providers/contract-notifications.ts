import { useEffect, useRef } from "react";
import { router } from "@inertiajs/react";
import { toast } from "sonner";

import { browserUrlTarget } from "@/base/utils/url-target";
import type { Notification } from "@/contracts/generated";
import { renderLabel } from "@/i18n/render-label";
import { useTranslation } from "@/i18n/useTranslation";

/**
 * Show the notifications of a page contract (`PageContract.notifications`)
 * through the same Sonner toasts as the flash messages.
 *
 * Each notification carries a level, a message, an optional title, an optional
 * `timeout` (milliseconds) and `dismissible`. With a title, the title is the
 * toast heading and the message is the description line. A `timeout` of 0 or
 * less keeps the toast until it is dismissed. An action with a link target
 * (http, https or a relative URL) becomes the toast action; other action kinds
 * are not rendered by the Community client.
 *
 * The toasts fire once per page: the notifications are compared by content,
 * together with the page key. A partial reload of the same page (a server-mode
 * table changing its sort, page, search or filter) sends the same
 * notifications again in a new array, and they do not show again. A different
 * page, or a change of the notifications, shows them; a response without
 * notifications resets the guard, so the same notifications coming back later
 * show again.
 */
export function useContractNotifications(
  notifications: Notification[] | undefined,
  pageKey?: string,
): void {
  const { t } = useTranslation();
  const lastRef = useRef<string | undefined>(undefined);

  useEffect(() => {
    if (!notifications || notifications.length === 0) {
      lastRef.current = undefined;
      return;
    }

    const signature = `${pageKey ?? ""}\u0000${JSON.stringify(notifications)}`;
    if (signature === lastRef.current) return;
    lastRef.current = signature;

    for (const notification of notifications) {
      // Own keys only: a level such as "constructor" must not reach Object.prototype.
      const level = Object.hasOwn(TOAST_FOR_LEVEL, notification.level)
        ? TOAST_FOR_LEVEL[notification.level]
        : "info";
      const target = notification.action?.target;

      const message = renderLabel(notification.message, t);
      const title = notification.title ? renderLabel(notification.title, t) : "";

      toast[level](title || message, {
        description: title ? message : undefined,
        duration: durationOf(notification.timeout),
        dismissible: notification.dismissible,
        closeButton: notification.dismissible,
        action:
          notification.action && target?.kind === "link" && isSafeHref(target.href)
            ? {
                label: renderLabel(notification.action.label, t),
                onClick: () => {
                  if (target.external) {
                    window.open(target.href, "_blank", "noopener");
                  } else {
                    router.visit(target.href);
                  }
                },
              }
            : undefined,
      });
    }
  }, [notifications, pageKey, t]);
}

/**
 * Sonner toast for each notification level of the contract. `danger` (the
 * contract name since 2.0.0) shows the error toast, and so does the legacy
 * `error`. A level this client does not know falls back to an info toast.
 */
const TOAST_FOR_LEVEL: Readonly<Record<string, "success" | "info" | "warning" | "error">> = {
  success: "success",
  info: "info",
  warning: "warning",
  danger: "error",
  // Legacy, outside the contract: `error` was renamed to `danger` in the 2.0.0
  // contract. A host still on an older middag-php-ui keeps sending `error`;
  // it shows the error toast, not an info one, during the transition. Remove
  // in a future major.
  error: "error",
};

/** Sonner treats 0 as "use the default" and a negative value as "close now": 0 or less means "stay". */
function durationOf(timeout: number | undefined): number | undefined {
  if (timeout === undefined) return undefined;
  return timeout <= 0 ? Infinity : timeout;
}

/** Only http(s) and relative URLs may become a toast action. */
function isSafeHref(href: string): boolean {
  // Read the target as a browser's URL parser does: tab, CR and LF are dropped
  // anywhere, and C0 controls and spaces at either end. Otherwise "/\t/host"
  // would pass as a relative URL and open as "//host".
  const url = browserUrlTarget(href);
  // "//host" and a slash or backslash read as a slash are protocol-relative for a browser.
  if (url.startsWith("//") || url.startsWith("/\\") || url.startsWith("\\")) return false;
  if (url.startsWith("/") || url.startsWith("?") || url.startsWith("#")) return true;

  try {
    const { protocol } = new URL(url);
    return protocol === "http:" || protocol === "https:";
  } catch {
    // No scheme: a relative reference.
    return url !== "" && !/^[a-z][a-z0-9+.-]*:/i.test(url);
  }
}
