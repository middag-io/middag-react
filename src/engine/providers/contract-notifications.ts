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
 * Each notification carries a level, a message, an optional title (shown as the
 * description line), an optional `timeout` (milliseconds) and `dismissible`.
 * An action with a link target becomes the toast action; other action kinds are
 * not rendered by the Community client. The toasts fire once per contract
 * (compared by content), not on every re-render.
 */
export function useContractNotifications(notifications: Notification[] | undefined): void {
  const { t } = useTranslation();
  const lastRef = useRef<string>("");

  useEffect(() => {
    if (!notifications || notifications.length === 0) return;

    const fingerprint = JSON.stringify(notifications);
    if (fingerprint === lastRef.current) return;
    lastRef.current = fingerprint;

    for (const notification of notifications) {
      const level = ["success", "info", "warning", "error"].includes(notification.level)
        ? (notification.level as "success" | "info" | "warning" | "error")
        : "info";
      const target = notification.action?.target;

      toast[level](renderLabel(notification.message, t), {
        description: notification.title ? renderLabel(notification.title, t) : undefined,
        duration: notification.timeout,
        dismissible: notification.dismissible,
        closeButton: notification.dismissible,
        action:
          notification.action && target?.kind === "link"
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
