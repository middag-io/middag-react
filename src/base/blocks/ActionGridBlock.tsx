/**
 * ActionGridBlock — grid of action cards with confirmation dialog.
 *
 * Each card displays an icon, title, description, and an action button.
 * When confirmText is present, an AlertDialog gates the action.
 * Actions execute via router.post/delete.
 */

"use client";

import { useCallback, useState, type ReactElement } from "react";
import { AlertCircleIcon, CheckmarkCircle01Icon } from "@hugeicons/core-free-icons";
import { HugeiconsIcon } from "@hugeicons/react";

import { useEditablePanel } from "@/base/context/EditablePanelContext";
import { ConfirmationDialog } from "@/base/partials/ConfirmationDialog";
import { ContentDialog } from "@/base/partials/ContentDialog";
import { useHeadingLevel } from "@/base/utils/heading-level";
import { getIcon } from "@/base/utils/icons";
import type { ActionGridBlockData } from "@/contracts/block-data";
import type { BlockDescriptor } from "@/contracts/page-contract";
import { usePageLinks } from "@/engine/PageLinks";
import { useCapabilityCheck } from "@/engine/providers/auth";
import type { BlockProps } from "@/engine/registries";
import { renderLabel } from "@/i18n/render-label";
import { useTranslation } from "@/i18n/useTranslation";
import { allowedByCapability } from "@/lib/actions/capability";
import { panelRecordOf } from "@/lib/actions/panel-record";
import { resolveActionTarget } from "@/lib/actions/resolve-action-target";
import { warnUnsupportedActionTarget } from "@/lib/actions/unsupported-target";
import { router } from "@/lib/transport";
import { Alert, AlertAction, AlertDescription, AlertTitle } from "@/primitives/reui/alert";
import { Badge } from "@/primitives/reui/badge";
import { Button } from "@/primitives/reui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/primitives/reui/card";
import { Spinner } from "@/primitives/reui/spinner";

export function ActionGridBlock({ block }: BlockProps<ActionGridBlockData>): ReactElement {
  const { t } = useTranslation();
  const can = useCapabilityCheck();
  const { data } = block;
  // The host gates an action the user may not run; the server still refuses it.
  const items = allowedByCapability(data.items, can);
  // Tie dismissal to the specific flash, so a new server message re-shows the
  // alert instead of staying suppressed after a previous dismissal.
  const flashKey = data.flash ? `${data.flash.success}:${data.flash.message}` : null;
  const [dismissedKey, setDismissedKey] = useState<string | null>(null);
  const isDismissed = dismissedKey !== null && dismissedKey === flashKey;

  return (
    <div className="space-y-6">
      {data.flash && !isDismissed && (
        <Alert variant={data.flash.success ? "success" : "destructive"}>
          <HugeiconsIcon
            icon={data.flash.success ? CheckmarkCircle01Icon : AlertCircleIcon}
            className="icon-md"
          />
          <AlertTitle>
            {data.flash.success
              ? t("middag.ui.action_grid.success")
              : t("middag.ui.action_grid.error")}
          </AlertTitle>
          <AlertDescription>{data.flash.message}</AlertDescription>
          <AlertAction>
            <Button variant="ghost" size="xs" onClick={() => setDismissedKey(flashKey)}>
              {t("middag.ui.dismiss")}
            </Button>
          </AlertAction>
        </Alert>
      )}

      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        {items.map((item) => (
          <ActionCard key={item.id} item={item} />
        ))}
      </div>
    </div>
  );
}

function ActionCard({ item }: { item: ActionGridBlockData["items"][number] }): ReactElement {
  const { t } = useTranslation();
  const headingLevel = useHeadingLevel();
  const Icon = getIcon(item.icon ?? "");
  const [showConfirm, setShowConfirm] = useState(false);
  const [showContent, setShowContent] = useState(false);
  const { open: openPanel, enabled: panelEnabled } = useEditablePanel();

  const links = usePageLinks();

  const executeAction = useCallback(() => {
    const target = resolveActionTarget(item);
    // An action grid item has no record of its own, so the panel opens on the
    // record the target names, and otherwise as a fixed resource (UI-006).
    if (target.kind === "panel") {
      if (!panelEnabled) {
        warnUnsupportedActionTarget(target, {
          actionId: item.id,
          surface: "an action grid item",
          requestedKind: item.target?.kind,
        });
        return;
      }
      openPanel(panelRecordOf(target), { size: target.size, source: target.source });
      return;
    }
    if (target.kind === "modal") {
      // Nowhere to navigate: the body travels on the target and opens here.
      setShowContent(true);
    } else if (!links.placeOf(target.url)) {
      warnUnsupportedActionTarget(target, {
        actionId: item.id,
        surface: "an action grid item",
        requestedKind: item.target?.kind,
      });
    } else if (target.kind === "link") {
      links.open(target.url, { newTab: target.external });
    } else if (target.method === "delete") {
      router.delete(target.url);
    } else {
      const method = target.method as "post" | "put" | "patch";
      router[method](target.url);
    }
  }, [item, links, openPanel, panelEnabled]);

  const handleClick = useCallback(() => {
    if (item.confirmation) {
      setShowConfirm(true);
    } else {
      executeAction();
    }
  }, [item.confirmation, executeAction]);

  return (
    <Card>
      <CardHeader>
        <div className="flex items-start gap-3">
          <Badge variant="secondary" size="xl" radius="full" className="shrink-0">
            <HugeiconsIcon icon={Icon} className="icon-md" />
          </Badge>
          <div className="min-w-0">
            <CardTitle role="heading" aria-level={headingLevel} className="type-body">
              {renderLabel(item.title, t)}
            </CardTitle>
            <CardDescription className="mt-1">{renderLabel(item.description, t)}</CardDescription>
          </div>
        </div>
      </CardHeader>
      <CardContent>
        {/* `loading`/`disabled` are part of the Action contract (generated from
            Middag\Ui) but were ignored here: the server could flag an action
            as in progress while the button stayed active and clickable.
            `loading` implies disabled, because resubmitting during processing
            is what the flag exists to prevent. */}
        <Button
          variant="outline"
          size="sm"
          className="w-full"
          onClick={handleClick}
          disabled={item.disabled === true || item.loading === true}
        >
          {item.loading === true && <Spinner className="mr-2 size-4" />}
          {renderLabel(item.label, t)}
        </Button>
        {item.target.kind === "modal" && (
          <ContentDialog
            open={showContent}
            onClose={() => setShowContent(false)}
            title={item.target.title ? renderLabel(item.target.title, t) : undefined}
            blocks={(item.target.blocks ?? []) as BlockDescriptor[]}
            size={item.target.size}
          />
        )}
        {item.confirmation && (
          <ConfirmationDialog
            open={showConfirm}
            onClose={() => setShowConfirm(false)}
            onConfirm={() => {
              executeAction();
              setShowConfirm(false);
            }}
            title={renderLabel(item.confirmation.title, t)}
            message={renderLabel(item.confirmation.message, t)}
            intent={item.confirmation.intent}
            confirmLabel={
              item.confirmation.confirmLabel
                ? renderLabel(item.confirmation.confirmLabel, t)
                : undefined
            }
            cancelLabel={
              item.confirmation.cancelLabel
                ? renderLabel(item.confirmation.cancelLabel, t)
                : undefined
            }
          />
        )}
      </CardContent>
    </Card>
  );
}
