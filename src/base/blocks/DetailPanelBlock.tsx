/**
 * DetailPanelBlock — sectioned key-value detail panel.
 *
 * Delegates to DetailSection partial (created by partials-builder agent).
 * Stub implementation until DetailSection is available — renders fields directly.
 */

import { useCallback, useState, type ReactElement } from "react";
import { CheckmarkCircle01Icon, Copy01Icon } from "@hugeicons/core-free-icons";
import { HugeiconsIcon } from "@hugeicons/react";
import type { TFunction } from "i18next";

import { useEditablePanel } from "@/base/context/EditablePanelContext";
import { ConfirmationDialog } from "@/base/partials/ConfirmationDialog";
import { ContentDialog } from "@/base/partials/ContentDialog";
import { buttonPropsForIntent } from "@/base/utils/action-intent";
import { useHeadingLevel } from "@/base/utils/heading-level";
import { getIcon } from "@/base/utils/icons";
import type {
  DetailPanelBlockData,
  DetailPanelFieldDef,
  ExecutableAction,
} from "@/contracts/block-data";
import type { BlockDescriptor } from "@/contracts/page-contract";
import { EntityLink } from "@/engine/EntityRoutes";
import { PageLink, usePageLinks } from "@/engine/PageLinks";
import { useCapabilityCheck } from "@/engine/providers/auth";
import type { BlockProps } from "@/engine/registries";
import { renderLabel } from "@/i18n/render-label";
import { useTranslation } from "@/i18n/useTranslation";
import { allowedByCapability } from "@/lib/actions/capability";
import { panelRecordOf } from "@/lib/actions/panel-record";
import { resolveActionTarget } from "@/lib/actions/resolve-action-target";
import { warnUnsupportedActionTarget } from "@/lib/actions/unsupported-target";
import { router } from "@/lib/transport";
import { Button } from "@/primitives/reui/button";
import { Skeleton } from "@/primitives/reui/skeleton";

export function DetailPanelBlock({ block }: BlockProps<DetailPanelBlockData>): ReactElement {
  const { t } = useTranslation();
  const can = useCapabilityCheck();
  const Heading = `h${useHeadingLevel()}` as const;
  const { data, meta } = block;
  const isLoading = meta?.loading === true;

  if (isLoading) {
    return (
      <div className="space-y-6">
        <Skeleton className="h-5 w-32" />
        {[1, 2, 3, 4].map((i) => (
          <div key={i} className="grid grid-cols-[1fr_2fr] gap-4">
            <Skeleton className="h-4 w-20" />
            <Skeleton className="h-4 w-40" />
          </div>
        ))}
      </div>
    );
  }

  const copyableText = meta?.copyableText as string | undefined;

  return (
    <div className="space-y-8">
      {copyableText && <CopyReportButton text={copyableText} />}
      {data.sections.map((section) => (
        <section key={section.id} aria-label={renderLabel(section.title, t)}>
          <div className="mb-4 flex items-center justify-between">
            <Heading id={`${section.id}-heading`} className="text-foreground type-heading-md">
              {renderLabel(section.title, t)}
            </Heading>
            {/* The host gates an action the user may not run; the server still refuses it. */}
            {allowedByCapability(section.actions, can).length > 0 && (
              <div className="flex gap-2">
                {allowedByCapability(section.actions, can).map((action) => (
                  <SectionActionButton key={action.id} action={action} />
                ))}
              </div>
            )}
          </div>
          <dl className="grid gap-3 md:grid-cols-[1fr_2fr]">
            {section.fields.map((field) => (
              <div key={field.key} className="contents">
                <dt className="text-muted-foreground type-body md:text-right">
                  {renderLabel(field.label, t)}
                </dt>
                <dd className="text-foreground type-body">
                  <FieldValue field={field} t={t} />
                </dd>
              </div>
            ))}
          </dl>
        </section>
      ))}
    </div>
  );
}

function SectionActionButton({ action }: { action: ExecutableAction }): ReactElement {
  const { t } = useTranslation();
  const [showConfirm, setShowConfirm] = useState(false);
  const [showModal, setShowModal] = useState(false);
  const Icon = action.icon ? getIcon(action.icon) : undefined;
  const { open: openPanel, enabled: panelEnabled } = useEditablePanel();

  const links = usePageLinks();

  const executeAction = useCallback(() => {
    const target = resolveActionTarget(action);
    // Nowhere to navigate: the body travels on the target and opens here.
    if (target.kind === "modal") {
      setShowModal(true);
      return;
    }

    // A detail panel section has no record of its own — `DetailPanelFieldDef`
    // keeps the identity per field, and that field often points at another
    // record. So the section action was refused outright. Since UI-006 the
    // target can name the record the page is about, and with none it opens a
    // fixed resource, so the refusal is now only about having a panel at all.
    if (target.kind === "panel") {
      if (!panelEnabled) {
        warnUnsupportedActionTarget(target, {
          actionId: action.id,
          surface: "a detail panel action",
          requestedKind: action.target?.kind,
        });
        return;
      }
      openPanel(panelRecordOf(target), { size: target.size, source: target.source });
      return;
    }

    // No destination: an unknown kind resolves to an empty link, and
    // navigating to "" would reload the page.
    if (!links.placeOf(target.url)) {
      warnUnsupportedActionTarget(target, {
        actionId: action.id,
        surface: "a detail panel action",
        requestedKind: action.target?.kind,
      });
      return;
    }

    if (target.kind === "link") {
      links.open(target.url, { newTab: target.external });
    } else if (target.method === "delete") {
      router.delete(target.url, { preserveState: true });
    } else {
      const method = target.method as "post" | "put" | "patch";
      router[method](target.url, {} as never, { preserveState: true });
    }
  }, [action, links, openPanel, panelEnabled]);

  const handleClick = useCallback(() => {
    if (action.confirmation) {
      setShowConfirm(true);
    } else {
      executeAction();
    }
  }, [action.confirmation, executeAction]);

  const confirmation = action.confirmation;

  return (
    <>
      <Button
        {...buttonPropsForIntent(action.intent, "outline")}
        size="sm"
        onClick={handleClick}
        disabled={action.disabled}
      >
        {Icon && <HugeiconsIcon icon={Icon} className="icon-sm mr-1.5" />}
        {renderLabel(action.label, t)}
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
          onClose={() => setShowConfirm(false)}
          onConfirm={() => {
            executeAction();
            setShowConfirm(false);
          }}
          title={renderLabel(confirmation.title, t)}
          message={renderLabel(confirmation.message, t)}
          intent={confirmation.intent}
          confirmLabel={
            confirmation.confirmLabel ? renderLabel(confirmation.confirmLabel, t) : undefined
          }
          cancelLabel={
            confirmation.cancelLabel ? renderLabel(confirmation.cancelLabel, t) : undefined
          }
        />
      )}
    </>
  );
}

function FieldValue({ field, t }: { field: DetailPanelFieldDef; t: TFunction }): ReactElement {
  if (field.value === null || field.value === undefined) {
    return <span className="text-muted-foreground">&mdash;</span>;
  }
  if (typeof field.value === "boolean") {
    return <>{field.value ? t("middag.ui.common.yes") : t("middag.ui.common.no")}</>;
  }
  const text = String(field.value);
  // Entity link resolution
  if (field.entity) {
    return (
      <EntityLink type={field.entity.type} id={field.entity.id}>
        {text}
      </EntityLink>
    );
  }
  const href = field.href || (field.kind === "email" ? `mailto:${text}` : undefined);
  const address = href ?? (field.kind === "link" ? text : undefined);
  return address ? (
    <PageLink href={address} className="text-primary hover:underline">
      {text}
    </PageLink>
  ) : (
    <>{text}</>
  );
}

function CopyReportButton({ text }: { text: string }): ReactElement {
  const { t } = useTranslation();
  const [copied, setCopied] = useState(false);

  async function handleCopy() {
    try {
      await navigator.clipboard.writeText(text);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      // Clipboard API may fail in insecure contexts.
    }
  }

  return (
    <div className="flex justify-end">
      <Button variant="outline" size="sm" onClick={handleCopy}>
        <HugeiconsIcon icon={copied ? CheckmarkCircle01Icon : Copy01Icon} className="icon-sm" />
        {copied ? t("middag.ui.detail_panel.copied") : t("middag.ui.detail_panel.copy_report")}
      </Button>
    </div>
  );
}
