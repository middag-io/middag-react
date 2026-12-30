/**
 * ContractPage — entry point for any page driven by PageContract.
 *
 * Resolves shell → layout → blocks through registries.
 * Feature pages compose their contract in the backend; the runtime
 * handles rendering deterministically.
 *
 * Validation (D4): Zod validates the contract shape on entry. Invalid
 * contracts render a diagnostic panel in dev, preventing white screens.
 *
 * Fallbacks (D5): Unknown layout falls back to "stack" with console.warn.
 *
 * Contract version: a contract whose `version` this client does not know
 * reloads the page once (see `contract-version.ts`); if the same version comes
 * back, the person is told instead. While something is typed and not saved, the
 * last contract that this client knows stays on the screen with a notice.
 */

import {
  Suspense,
  useCallback,
  useEffect,
  useMemo,
  useState,
  useSyncExternalStore,
  type ReactElement,
} from "react";

import { NavErrorBoundary } from "@/base/partials/NavErrorBoundary";
import { OverlayScreen } from "@/base/shell/partials/OverlayScreen";
import type { BlockDescriptor, ContractPageProps } from "@/contracts/page-contract";
import { validatePageContract } from "@/contracts/page-contract-schema";
import {
  applyContractVersion,
  isOtherContractVersion,
  shouldReloadForContractVersion,
} from "@/engine/contract-version";
import { EntityRoutesProvider } from "@/engine/EntityRoutes";
import { isLazyBlock, LazyBlock } from "@/engine/LazyBlock";
import { PageLinksProvider } from "@/engine/PageLinks";
import { useContractNotifications } from "@/engine/providers/contract-notifications";
import { tellNewVersion } from "@/engine/providers/new-version";
import { resolveBlock, resolveLayout, resolveShell } from "@/engine/registries";
import { useTranslation } from "@/i18n/useTranslation";
import { hasUnsaved, onUnsavedChange } from "@/lib/unsaved";

// Registry-based dynamic component resolution. Shell and Layout are
// stable singleton references retrieved from the registry — not new components.
/** How long a reload may take to leave the page before the diagnostic shows. */
const RELOAD_GRACE_MS = 3000;

/* eslint-disable react-hooks/static-components */
export function ContractPage({
  contract: received,
  overlay,
  shellMode = "full",
}: ContractPageProps): ReactElement {
  // All hooks called unconditionally before any early returns.
  const { t } = useTranslation();

  // Nobody loses what they typed because the page changed its version.
  const unsaved = useSyncExternalStore(onUnsavedChange, hasUnsaved);
  const held = unsaved && isOtherContractVersion(received?.version);
  const [shown, setShown] = useState(received);
  if (!held && shown !== received) setShown(received);
  const contract = held ? shown : received;
  useEffect(() => (held ? tellNewVersion() : undefined), [held]);

  const validationErrors = useMemo(() => validatePageContract(contract), [contract]);

  // Unknown contract version: while a reload is due, render nothing; the
  // effect records the version and reloads. Once this tab already reloaded
  // for that version, the validation diagnostic below renders instead. When
  // the reload cannot start (storage refuses the guard) or does not leave the
  // page (a cancelled beforeunload prompt), the diagnostic renders too.
  const contractVersion = contract?.version;
  const [stuckVersion, setStuckVersion] = useState<unknown>(undefined);
  const reloadDue = useMemo(
    () => stuckVersion !== contractVersion && shouldReloadForContractVersion(contractVersion),
    // eslint-disable-next-line react-hooks/exhaustive-deps -- 'unsaved' is what the function reads
    [contractVersion, stuckVersion, unsaved],
  );
  useEffect(() => {
    const reloaded = applyContractVersion(contractVersion);
    if (!reloadDue) return undefined;
    // The guard is set when this run or an earlier one (StrictMode) started
    // the reload: give it time to leave the page. Otherwise storage refused
    // the guard and no reload started: show the diagnostic now.
    const underWay = reloaded || !shouldReloadForContractVersion(contractVersion);
    const timer = window.setTimeout(
      () => setStuckVersion(contractVersion),
      underWay ? RELOAD_GRACE_MS : 0,
    );
    return () => window.clearTimeout(timer);
  }, [contractVersion, reloadDue]);

  // page.notifications -> the same toasts as the flash messages.
  useContractNotifications(
    validationErrors ? undefined : contract?.notifications,
    contract?.page?.key,
    contract?.allowedLinks,
  );

  const Shell = useMemo(
    () => resolveShell(contract?.shell) ?? resolveShell("immersive"),
    [contract?.shell],
  );

  // unknown layout falls back to "stack" instead of rendering error
  const Layout = useMemo(() => {
    const resolved = resolveLayout(contract?.layout?.template);
    if (!resolved) {
      return resolveLayout("stack");
    }
    return resolved;
  }, [contract?.layout?.template]);

  // stable reference — prevents Layout re-renders if it's memoized
  const renderBlock = useCallback(
    (block: BlockDescriptor): ReactElement | null => {
      const Block = resolveBlock(block.type);

      if (!Block) {
        // role="alert" surfaces the diagnostic to assistive tech; the specific
        // block type is a dev-only detail — prod shows only the
        // translated category so internal keys never leak to end users.
        return (
          <div
            key={block.key}
            role="alert"
            className="border-muted-foreground/30 text-muted-foreground rounded border border-dashed p-2 text-xs"
          >
            {t("middag.ui.block.unknown_type")}
            {import.meta.env.DEV ? (
              <>
                {" "}
                <code>{block.type}</code>
              </>
            ) : null}
          </div>
        );
      }

      // Lazy blocks fetch data with a partial reload on mount
      if (isLazyBlock(block)) {
        return (
          <NavErrorBoundary key={block.key}>
            <LazyBlock block={block} Component={Block} />
          </NavErrorBoundary>
        );
      }

      return (
        <NavErrorBoundary key={block.key}>
          <Suspense fallback={<div className="bg-muted animate-pulse rounded p-4" />}>
            <Block block={block} />
          </Suspense>
        </NavErrorBoundary>
      );
    },
    [t],
  );

  // ── Early returns after all hooks ───────────────────────────────────────

  if (reloadDue) {
    return <></>;
  }

  if (validationErrors) {
    // The per-field validation list is a dev diagnostic; prod
    // renders only the translated headline inside the alert.
    return (
      <div
        role="alert"
        className="border-destructive/20 bg-destructive/10 text-destructive m-4 rounded-md border p-4 text-sm"
      >
        <p className="font-semibold">
          {t(
            isOtherContractVersion(contractVersion)
              ? "middag.ui.version.stuck"
              : "middag.ui.contract.invalid",
          )}
        </p>
        {import.meta.env.DEV ? (
          <ul className="mt-2 list-inside list-disc space-y-1">
            {validationErrors.map((err, i) => (
              <li key={i}>
                <code className="text-xs">{err.field || "root"}</code>: {err.message}
              </li>
            ))}
          </ul>
        ) : null}
      </div>
    );
  }

  if (!Layout) {
    return (
      <div
        role="alert"
        className="border-destructive/20 bg-destructive/10 text-destructive m-4 rounded-md border p-4 text-sm"
      >
        {t("middag.ui.layout.unknown_type")}
        {import.meta.env.DEV ? (
          <>
            {" "}
            <code>{contract.layout.template}</code>
          </>
        ) : null}
      </div>
    );
  }

  const layoutEl = <Layout layout={contract.layout} renderBlock={renderBlock} />;

  // Content-only: render EntityRoutesProvider + Layout WITHOUT the shell, so a
  // host that mounts the shell once (persistent layout route) can swap page
  // content beneath it without remounting — and re-triggering — the sidebar.
  if (shellMode === "content-only") {
    const contentOnly = (
      <PageLinksProvider allowed={contract.allowedLinks}>
        <EntityRoutesProvider entities={contract.entities ?? {}}>{layoutEl}</EntityRoutesProvider>
      </PageLinksProvider>
    );
    return overlay ? <OverlayScreen>{contentOnly}</OverlayScreen> : contentOnly;
  }

  if (!Shell) {
    return (
      <div
        role="alert"
        className="border-destructive/20 bg-destructive/10 text-destructive m-4 rounded-md border p-4 text-sm"
      >
        {t("middag.ui.shell.unknown_type")}
        {import.meta.env.DEV ? (
          <>
            {" "}
            <code>{contract.shell}</code>
          </>
        ) : null}
      </div>
    );
  }

  const shellContent = (
    <PageLinksProvider allowed={contract.allowedLinks}>
      <EntityRoutesProvider entities={contract.entities ?? {}}>
        <Shell>{layoutEl}</Shell>
      </EntityRoutesProvider>
    </PageLinksProvider>
  );

  if (overlay) {
    return <OverlayScreen>{shellContent}</OverlayScreen>;
  }

  return shellContent;
}
