/**
 * PageActionButton — handles navigation, API calls, loading, and confirmation.
 *
 * Replaces inline ActionButton in PageHeader with full v2 support:
 * - GET → Link navigation (existing)
 * - POST/PUT/PATCH/DELETE → in place with preserveState
 * - confirmation → ConfirmationDialog before executing
 * - loading state while request in-flight
 *
 * Navigation/request is resolved through `resolveActionTarget` (Phase-0 adapter seam)
 * so the later flip from flat `href`/`method` to the canonical `target` is a no-op
 * here; labels render through `renderLabel` for the same reason.
 *
 * @see Page Builder v2 spec §Gap 6
 */

import { useCallback, useState, type ReactElement } from "react";
import { HugeiconsIcon, type IconSvgElement } from "@hugeicons/react";

import { useEditablePanel } from "@/base/context/EditablePanelContext";
import { ConfirmationDialog } from "@/base/partials/ConfirmationDialog";
import { ContentDialog } from "@/base/partials/ContentDialog";
import { buttonPropsForIntent } from "@/base/utils/action-intent";
import { getIcon, hasIcon } from "@/base/utils/icons";
import type { BlockDescriptor, PageAction } from "@/contracts/page-contract";
import { PageLink, usePageLinks } from "@/engine/PageLinks";
import { renderLabel } from "@/i18n/render-label";
import { useTranslation } from "@/i18n/useTranslation";
import { panelRecordOf } from "@/lib/actions/panel-record";
import { resolveActionTarget } from "@/lib/actions/resolve-action-target";
import { warnUnsupportedActionTarget } from "@/lib/actions/unsupported-target";
import { actionTestId } from "@/lib/test-ids";
import { router } from "@/lib/transport";
import { Button } from "@/primitives/reui/button";

export function PageActionButton({ action }: { action: PageAction }): ReactElement {
  const { t } = useTranslation();
  const [isLoading, setIsLoading] = useState(false);
  const [showConfirm, setShowConfirm] = useState(false);
  const [isWaiting, setIsWaiting] = useState(false);
  const [showModal, setShowModal] = useState(false);
  const { open: openPanel, enabled: panelEnabled } = useEditablePanel();

  const target = resolveActionTarget(action);
  const intentProps = buttonPropsForIntent(action.intent, "outline");
  const isNavigation = target.kind === "link";
  // External loading (server-driven via action.loading) merges with local in-flight state
  const effectiveLoading = isLoading || action.loading === true;

  const links = usePageLinks();

  const executeAction = useCallback(() => {
    // A page action has no record of its own, so the panel opens on the record
    // the target names, and otherwise as a fixed resource — a create form, a
    // settings screen (UI-006).
    if (target.kind === "panel") {
      // No provider on the page: nothing can open, so the action says so
      // instead of going quiet.
      if (!panelEnabled) {
        warnUnsupportedActionTarget(target, {
          actionId: action.id,
          surface: "a page action",
          requestedKind: action.target?.kind,
        });
        return;
      }
      openPanel(panelRecordOf(target), { size: target.size, source: target.source });
      return;
    }

    // Nowhere to navigate: the body travels on the target and opens here.
    if (target.kind === "modal") {
      setShowModal(true);
      return;
    }

    if (!links.placeOf(target.url)) {
      warnUnsupportedActionTarget(target, {
        actionId: action.id,
        surface: "a page action",
        requestedKind: action.target?.kind,
      });
      return;
    }

    if (isNavigation) {
      links.open(target.url, { newTab: target.external });
      return;
    }

    setIsLoading(true);

    const options = {
      preserveState: true,
      preserveScroll: true,
      onFinish: () => {
        if (!action.confirmation?.waitForPolling) {
          setIsLoading(false);
        }
      },
    };
    if (target.method === "delete") {
      // router.delete signature is (url, options) — no data arg.
      router.delete(target.url, options);
    } else {
      const method = target.method as "post" | "put" | "patch";
      router[method](target.url, {} as never, options);
    }

    if (action.confirmation?.waitForPolling) {
      setIsWaiting(true);
    }
  }, [action, target, isNavigation, links, openPanel, panelEnabled]);

  const confirmation = action.confirmation;

  const handleClick = useCallback(() => {
    if (confirmation) {
      setShowConfirm(true);
    } else {
      executeAction();
    }
  }, [confirmation, executeAction]);

  const handleConfirm = useCallback(() => {
    // Execute FIRST, then close — avoids onOpenChange race condition
    executeAction();
    if (!action.confirmation?.waitForPolling) {
      setShowConfirm(false);
    }
  }, [action, executeAction]);

  const handleCloseConfirm = useCallback(() => {
    setShowConfirm(false);
    setIsWaiting(false);
    // Only reset loading if no request is in-flight
    if (!isLoading) {
      setIsLoading(false);
    }
  }, [isLoading]);

  const label = renderLabel(action.label, t);

  /**
   * The action's icon, when it names one the registry knows.
   *
   * `Action.icon` has always been part of the contract and this button ignored
   * it, so every page action and every tab-strip action rendered label-only
   * while the contract said otherwise. `hasIcon` gates the lookup because
   * `getIcon` answers an unregistered name with a generic inbox glyph — drawing
   * the wrong picture confidently is worse than drawing none.
   */
  const icon =
    action.icon && hasIcon(action.icon) ? (
      <HugeiconsIcon icon={getIcon(action.icon) as unknown as IconSvgElement} className="icon-sm" />
    ) : null;

  // Simple navigation link (GET, no confirmation). A disabled action never renders
  // as an anchor: an <a> keeps its href and ignores `disabled`, so it would stay
  // navigable and look enabled. It falls through to the locked <button> below.
  if (
    isNavigation &&
    links.placeOf(target.url) &&
    !confirmation &&
    !action.loading &&
    !action.disabled
  ) {
    return (
      <Button data-testid={actionTestId(action.id)} {...intentProps} size="sm" asChild>
        <PageLink href={target.url} target={target.external ? "_blank" : undefined}>
          {icon}
          {label}
        </PageLink>
      </Button>
    );
  }

  return (
    <>
      <Button
        data-testid={actionTestId(action.id)}
        {...intentProps}
        size="sm"
        onClick={handleClick}
        data-locked={action.disabled ? "true" : undefined}
        disabled={action.disabled || effectiveLoading}
        aria-disabled={action.disabled || effectiveLoading}
      >
        {!effectiveLoading && icon}
        {effectiveLoading && (
          <svg
            className="icon-sm mr-2 animate-spin"
            xmlns="http://www.w3.org/2000/svg"
            fill="none"
            viewBox="0 0 24 24"
          >
            <circle
              className="opacity-25"
              cx="12"
              cy="12"
              r="10"
              stroke="currentColor"
              strokeWidth="4"
            />
            <path
              className="opacity-75"
              fill="currentColor"
              d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4z"
            />
          </svg>
        )}
        {label}
      </Button>

      {action.target?.kind === "modal" && (
        <ContentDialog
          open={showModal}
          onClose={() => setShowModal(false)}
          title={action.target.title ? renderLabel(action.target.title, t) : undefined}
          blocks={(action.target.blocks ?? []) as BlockDescriptor[]}
          size={action.target.size}
        />
      )}

      {confirmation && (
        <ConfirmationDialog
          open={showConfirm}
          onClose={handleCloseConfirm}
          onConfirm={handleConfirm}
          title={renderLabel(confirmation.title, t)}
          message={renderLabel(confirmation.message, t)}
          intent={confirmation.intent}
          confirmLabel={
            confirmation.confirmLabel ? renderLabel(confirmation.confirmLabel, t) : undefined
          }
          cancelLabel={
            confirmation.cancelLabel ? renderLabel(confirmation.cancelLabel, t) : undefined
          }
          waiting={isWaiting}
          waitingMessage={
            confirmation.waitingMessage ? renderLabel(confirmation.waitingMessage, t) : undefined
          }
        />
      )}
    </>
  );
}
