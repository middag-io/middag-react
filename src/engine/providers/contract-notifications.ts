import { useEffect, useRef } from "react";
import { router } from "@inertiajs/react";
import { toast } from "sonner";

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
 * The toasts fire once per array the server sent: the array is compared by
 * identity, because Inertia hands over a new object on every response and a
 * re-render keeps the reference. The same notification in a second response
 * therefore shows again, and a response without notifications resets the guard.
 */
export function useContractNotifications(notifications: Notification[] | undefined): void {
  const { t } = useTranslation();
  const lastRef = useRef<Notification[] | undefined>(undefined);

  useEffect(() => {
    if (!notifications || notifications.length === 0) {
      lastRef.current = undefined;
      return;
    }

    if (notifications === lastRef.current) return;
    lastRef.current = notifications;

    for (const notification of notifications) {
      const level = ["success", "info", "warning", "error"].includes(notification.level)
        ? (notification.level as "success" | "info" | "warning" | "error")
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
  }, [notifications, t]);
}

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
  const url = href
    .replace(/[\t\n\r]/g, "")
    // eslint-disable-next-line no-control-regex
    .replace(/^[\u0000-\u0020]+|[\u0000-\u0020]+$/g, "");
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
