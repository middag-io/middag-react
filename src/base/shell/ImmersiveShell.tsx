/**
 * ImmersiveShell — full-screen shell with minimal chrome.
 *
 * No sidebar, no persistent navigation. Only a slim top bar with
 * a back/close button and optional title. Designed for focused
 * experiences: wizards, flow editors, onboarding, presentations.
 *
 * The host can provide a `backHref` in the page contract to control
 * where the close button navigates (defaults to browser history back).
 *
 * The page title is the level-1 heading, and a skip link (opt out with
 * `skipLink={false}`) jumps to the main region, #middag-main-content.
 */

import { useCallback, type ReactElement } from "react";

import { TruncatedText } from "@/base/partials/TruncatedText";
import { useDeclaredAppearance } from "@/base/theme/useDeclaredAppearance";
import type { PageMeta } from "@/contracts/page-contract";
import type { SharedProps } from "@/contracts/shared-props";
import { usePageLinks } from "@/engine/PageLinks";
import type { ShellProps } from "@/engine/registries";
import { renderLabel } from "@/i18n/render-label";
import { useTranslation } from "@/i18n/useTranslation";
import { usePage } from "@/lib/transport-react";
import { Toaster } from "@/primitives/reui/sonner";

export interface ImmersiveShellProps extends ShellProps {
  /** Render the skip-to-content link (default true). Hosts that already render one pass false. */
  skipLink?: boolean;
}

export function ImmersiveShell({ children, skipLink = true }: ImmersiveShellProps): ReactElement {
  const { t } = useTranslation();
  const { props } = usePage<SharedProps>();
  useDeclaredAppearance((props as SharedProps).theme?.appearance);

  const page: PageMeta = (props as SharedProps & { contract?: { page?: PageMeta } }).contract
    ?.page ?? {
    key: "unknown",
    title: "",
    breadcrumbs: [],
    actions: [],
  };

  const backHref = page.breadcrumbs?.[page.breadcrumbs.length - 1]?.href;

  const links = usePageLinks();
  const handleClose = useCallback(() => {
    if (!links.open(backHref)) window.history.back();
  }, [backHref, links]);

  return (
    <div className="bg-background text-foreground relative flex min-h-screen flex-col">
      {/* First focusable element: lets keyboard users skip the top bar. Hidden
          until focused by an unlayered rule in tailwind.css (see BasicShell). */}
      {skipLink && (
        <a
          href="#middag-main-content"
          data-slot="skip-link"
          className="bg-background text-foreground focus-visible:ring-ring rounded-small type-body shadow-overlay px-3 py-2 font-medium focus-visible:ring-2 focus-visible:outline-none"
        >
          {t("middag.ui.shell.skip_to_content")}
        </a>
      )}

      {/* Slim top bar */}
      <header className="border-border flex h-12 shrink-0 items-center gap-3 border-b px-4">
        <button
          type="button"
          onClick={handleClose}
          className="text-muted-foreground hover:text-foreground rounded-small flex h-8 w-8 items-center justify-center transition-colors"
          aria-label={t("middag.ui.close")}
        >
          <svg
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth={2}
            className="icon-lg"
          >
            <path d="M18 6 6 18M6 6l12 12" />
          </svg>
        </button>

        {/* The page title is the level-1 heading; the wrapper carries the look
            (tailwind.css resets host h1 styles on [data-slot="page-title"]). */}
        {page.title && (
          <div className="text-foreground type-body min-w-0 font-medium">
            <TruncatedText as="h1" data-slot="page-title">
              {renderLabel(page.title, t)}
            </TruncatedText>
          </div>
        )}
      </header>

      {/* Full-bleed content */}
      <main
        id="middag-main-content"
        tabIndex={-1}
        className="flex min-h-0 flex-1 flex-col focus:outline-none"
        aria-live="polite"
        aria-busy="false"
      >
        {children}
      </main>

      <Toaster position="bottom-right" richColors />
    </div>
  );
}
