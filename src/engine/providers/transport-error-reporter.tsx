/**
 * TransportErrorReporter — routes the failures of the transport to telemetry + UX.
 *
 * The transport emits `httpException` (the server returned an error response) and
 * `networkError` (the request never completed). With no handler wired, both
 * vanish silently. This headless, pass-through component forwards them to the
 * injected {@link ErrorReporter} (telemetry) and surfaces a toast so the user
 * sees the failure.
 *
 * Mount it inside `ErrorReporterProvider` + `I18nProvider`, alongside the
 * `Toaster`. It owns no context — it only subscribes to router events.
 *
 * @example
 * <ErrorReporterProvider reporter={sentryReporter}>
 *   <I18nProvider>
 *     <TransportErrorReporter>
 *       <App />
 *     </TransportErrorReporter>
 *   </I18nProvider>
 * </ErrorReporterProvider>
 */

import { useEffect, type ReactNode } from "react";
import { toast } from "sonner";

import { useTranslation } from "@/i18n/useTranslation";
import { router } from "@/lib/transport";

import { useErrorReporter } from "./error-reporter";
import { isMissingFile, reloadForMissingFile } from "./new-version";

export function TransportErrorReporter({ children }: { children: ReactNode }) {
  const reporter = useErrorReporter();
  const { t } = useTranslation();

  useEffect(() => {
    const offHttp = router.on("httpException", (event) => {
      const { status } = event;
      reporter.captureError(new Error(`HTTP exception (${status})`), {
        component: "transport",
        action: "httpException",
        status,
      });
      toast.error(t("middag.ui.errors.http"));
    });

    const offNetwork = router.on("networkError", (event) => {
      reporter.captureError(event.error, {
        component: "transport",
        action: "networkError",
      });
      // The file of the next page is gone, and not the connection.
      if (isMissingFile(event.error)) reloadForMissingFile(event.error);
      else toast.error(t("middag.ui.errors.network"));
    });

    return () => {
      offHttp();
      offNetwork();
    };
  }, [reporter, t]);

  return <>{children}</>;
}
