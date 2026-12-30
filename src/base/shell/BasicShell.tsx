/**
 * BasicShell — Community app shell with a simple sidebar + header.
 *
 * The Community counterpart to the Pro ProductShell: a persistent sidebar
 * with flat navigation (no drilldown, quick-find, or command palette) plus a
 * header with title + breadcrumbs and a light/dark toggle. Built entirely from
 * the ReUI sidebar primitives, so any Community consumer gets a usable
 * dashboard frame without @middag-io/react-pro.
 *
 * Reads navigation from shared props (NavigationTree, rendered flat —
 * top-level groups with one level of children) and page meta from the contract.
 * For rich navigation (drilldown, search, chrome panels), use the Pro
 * ProductShell via @middag-io/react-pro's registerProDefaults().
 */

import { type ReactElement } from "react";
import { HugeiconsIcon } from "@hugeicons/react";

import type { EditablePanelConfig } from "@/base/context/EditablePanelContext";
import { useIsDark } from "@/base/hooks/useIsDark";
import { PageActionButton } from "@/base/partials/PageActionButton";
import { TruncatedText } from "@/base/partials/TruncatedText";
import { EditablePanelProvider } from "@/base/shell/partials/EditablePanelProvider";
import { InlineEditablePanel } from "@/base/shell/partials/InlineEditablePanel";
import { setAppearance } from "@/base/theme/appearance";
import { useDeclaredAppearance } from "@/base/theme/useDeclaredAppearance";
import { HeadingLevelProvider } from "@/base/utils/heading-level";
import {
  resolveEmphasis,
  resolveTone,
  toneBadgeClass,
  toneIcon,
  toneStyle,
} from "@/base/utils/tone";
import type { NavigationNode, NavigationTree } from "@/contracts/navigation";
import type { PageMeta } from "@/contracts/page-contract";
import type { SharedAuth, SharedProps } from "@/contracts/shared-props";
import { useCapabilityCheck } from "@/engine/providers/auth";
import type { ShellProps } from "@/engine/registries";
import { renderLabel } from "@/i18n/render-label";
import { useTranslation } from "@/i18n/useTranslation";
import { allowedByCapability } from "@/lib/actions/capability";
import { router } from "@/lib/transport";
import { Link, usePage } from "@/lib/transport-react";
import { cn } from "@/lib/utils";
import { Avatar, AvatarFallback, AvatarImage } from "@/primitives/reui/avatar";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/primitives/reui/dropdown-menu";
import {
  Sidebar,
  SidebarContent,
  SidebarFooter,
  SidebarGroup,
  SidebarGroupLabel,
  SidebarHeader,
  SidebarMenu,
  SidebarMenuBadge,
  SidebarMenuButton,
  SidebarMenuItem,
  SidebarProvider,
  SidebarTrigger,
} from "@/primitives/reui/sidebar";
import { Toaster } from "@/primitives/reui/sonner";

const EMPTY_NAV: NavigationTree = { tree: [], footer: [], activeKey: "" };

/** An absolute http(s) URL leaves the app, so the transport must not handle it. */
function isExternalHref(href: string): boolean {
  return /^https?:\/\//i.test(href);
}

/**
 * A single navigation leaf — a link (or label-only node) inside the menu. The
 * node `tone` draws a status icon before the label; `badge` renders beside the
 * link, coloured by the tone and weighted by `badgeEmphasis`.
 */
function NavLeaf({ node, activeKey }: { node: NavigationNode; activeKey: string }): ReactElement {
  const { t } = useTranslation();
  const isActive = node.key === activeKey;
  const label = renderLabel(node.label, t);
  const content = (
    <>
      {node.tone != null && (
        // An icon per tone, not a dot: its shape says the state where the
        // dot said it by colour alone (middag-react#206).
        <HugeiconsIcon
          icon={toneIcon(node.tone)}
          data-testid="nav-tone-dot"
          data-tone={resolveTone(node.tone)}
          className={cn("icon-sm shrink-0", toneStyle(node.tone).text)}
          aria-hidden="true"
        />
      )}
      <TruncatedText>{label}</TruncatedText>
      {/* The dot is colour only: name the state for screen readers too. */}
      {node.tone != null && (
        <span className="sr-only" data-testid="nav-tone-label">
          {`, ${t(`middag.ui.status.appearance_${resolveTone(node.tone)}`)}`}
        </span>
      )}
    </>
  );

  return (
    <SidebarMenuItem>
      <SidebarMenuButton asChild={!!node.href} isActive={isActive}>
        {node.href && (node.target || isExternalHref(node.href)) ? (
          <a
            href={node.href}
            target={node.target}
            rel="noopener noreferrer"
            aria-current={isActive ? "page" : undefined}
          >
            {content}
          </a>
        ) : node.href ? (
          <Link href={node.href} prefetch="hover" aria-current={isActive ? "page" : undefined}>
            {content}
          </Link>
        ) : (
          content
        )}
      </SidebarMenuButton>
      {node.badge && (
        <SidebarMenuBadge
          data-emphasis={resolveEmphasis(node.badgeEmphasis)}
          className={toneBadgeClass(node.tone, node.badgeEmphasis)}
        >
          {node.badge}
        </SidebarMenuBadge>
      )}
    </SidebarMenuItem>
  );
}

/**
 * HeaderUserMenu — account avatar + dropdown (identity, logout).
 *
 * The Community shell previously exposed no signed-in identity and no logout
 * affordance (only the sidebar-footer theme toggle). Logout is intentionally
 * data-driven: it POSTs to `logoutUrl` (canonically `auth.logoutUrl`; a
 * top-level `logoutUrl` shared prop is accepted as a fallback) so consumers
 * with different auth backends (Moodle, WordPress) set their own endpoint and
 * the generic shell never hard-codes an app route. The item is hidden entirely
 * when no `logoutUrl` is provided.
 */
function HeaderUserMenu({
  auth,
  logoutUrl,
  csrfToken,
}: {
  auth: SharedAuth;
  logoutUrl?: string;
  csrfToken?: string;
}): ReactElement {
  const { t } = useTranslation();
  const initials =
    auth.name
      .split(/\s+/)
      .filter(Boolean)
      .slice(0, 2)
      .map((word) => word[0]?.toUpperCase() ?? "")
      .join("") || "?";

  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <button
          type="button"
          className="focus-visible:ring-ring rounded-round transition-opacity hover:opacity-80 focus-visible:ring-2 focus-visible:outline-none"
          aria-label={auth.name}
        >
          <Avatar className="size-8">
            {auth.avatarUrl ? <AvatarImage src={auth.avatarUrl} alt={auth.name} /> : null}
            <AvatarFallback className="type-body-sm">{initials}</AvatarFallback>
          </Avatar>
        </button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="w-56">
        <DropdownMenuLabel>
          <div className="flex min-w-0 flex-col">
            <TruncatedText className="type-body font-medium">{auth.name}</TruncatedText>
            {auth.email ? (
              <TruncatedText className="text-muted-foreground type-body-sm font-normal">
                {auth.email}
              </TruncatedText>
            ) : null}
          </div>
        </DropdownMenuLabel>
        {logoutUrl ? (
          <>
            <DropdownMenuSeparator />
            <DropdownMenuItem
              className="text-destructive focus:text-destructive"
              onSelect={() => router.post(logoutUrl, csrfToken ? { _token: csrfToken } : {})}
            >
              {t("middag.ui.auth.sign_out")}
            </DropdownMenuItem>
          </>
        ) : null}
      </DropdownMenuContent>
    </DropdownMenu>
  );
}

/** Element that renders the page title in the BasicShell header. */
export type BasicShellTitleTag = "h1" | "h2" | "div";

export interface BasicShellProps extends ShellProps {
  /**
   * Element for the page title (default "h1"). Embedded hosts whose page
   * already has an h1 pass "h2" or "div". With "h2", the first headings of the
   * content are h3; otherwise they are h2.
   */
  titleAs?: BasicShellTitleTag;
  /** Render the skip-to-content link (default true). Hosts that already render one pass false. */
  skipLink?: boolean;
}

export function BasicShell({
  children,
  titleAs: TitleTag = "h1",
  skipLink = true,
}: BasicShellProps): ReactElement {
  const { t } = useTranslation();
  const { props } = usePage<SharedProps>();
  const isDark = useIsDark();
  useDeclaredAppearance((props as SharedProps).theme?.appearance);

  const nav: NavigationTree = (props as SharedProps).navigation ?? EMPTY_NAV;
  const can = useCapabilityCheck();
  const page: PageMeta = (props as SharedProps & { contract?: { page?: PageMeta } }).contract
    ?.page ?? { key: "unknown", title: "", breadcrumbs: [], actions: [] };

  // Header-right chrome inputs. `actions` are the contract's page-level actions
  // (Edit, back, etc.) — previously destructured into `page` but never rendered.
  // `logoutUrl`/`csrfToken` are optional shared props the app supplies.
  const auth: SharedAuth | null | undefined = (props as SharedProps).auth;
  // The host gates an action the user may not run; the server still refuses it.
  const actions = allowedByCapability(page.actions, can);
  // Canonical source is `auth.logoutUrl`; a top-level `logoutUrl` shared prop
  // is accepted as a fallback for hosts that inject it outside the auth object.
  const logoutUrl =
    auth?.logoutUrl ?? ((props as Record<string, unknown>).logoutUrl as string | undefined);
  const csrfToken = (props as Record<string, unknown>).csrfToken as string | undefined;
  // `editablePanel` (a page prop): the page-level source of the drawer — the
  // form URL with its `{id}`, the save URL and the width.
  //
  // The provider is mounted either way. Since UI-006 a `panel` action can
  // carry its own `endpoint`, `submitEndpoint` and `submitMethod`, so a page
  // with no `editablePanel` prop can still open a panel, and mounting only on
  // the prop would make those actions do nothing. The provider costs a context
  // and `InlineEditablePanel` renders nothing until something opens it; an
  // action that carries no URLs on a page that ships no config is refused by
  // the provider, with a diagnostic naming both halves of the reason.
  const editablePanel = (props as SharedProps & { editablePanel?: EditablePanelConfig })
    .editablePanel;

  const shell = (
    <SidebarProvider>
      {/* First focusable element: lets keyboard users skip the navigation. */}
      {/* Hidden until focused by an unlayered rule in tailwind.css, not by
          sr-only: host themes (Bootstrap) ship their own unlayered .sr-only,
          which would keep the link clipped even on focus. */}
      {skipLink && (
        <a
          href="#middag-main-content"
          data-slot="skip-link"
          className="bg-background text-foreground focus-visible:ring-ring rounded-small type-body shadow-overlay px-3 py-2 font-medium focus-visible:ring-2 focus-visible:outline-none"
        >
          {t("middag.ui.shell.skip_to_content")}
        </a>
      )}

      <Sidebar collapsible="offcanvas" className="border-sidebar-border bg-sidebar border-r">
        <SidebarHeader className="border-sidebar-border border-b px-4 py-3">
          <span className="text-sidebar-foreground type-heading-xs">MIDDAG</span>
        </SidebarHeader>

        <SidebarContent>
          {(nav.tree ?? []).map((node) =>
            node.children?.length ? (
              <SidebarGroup key={node.key}>
                <SidebarGroupLabel>{renderLabel(node.label, t)}</SidebarGroupLabel>
                <SidebarMenu>
                  {node.children.map((child) => (
                    <NavLeaf key={child.key} node={child} activeKey={nav.activeKey} />
                  ))}
                </SidebarMenu>
              </SidebarGroup>
            ) : (
              <SidebarGroup key={node.key}>
                <SidebarMenu>
                  <NavLeaf node={node} activeKey={nav.activeKey} />
                </SidebarMenu>
              </SidebarGroup>
            ),
          )}

          {(nav.footer ?? []).length > 0 && (
            <SidebarGroup className="mt-auto">
              <SidebarMenu>
                {(nav.footer ?? []).map((node) => (
                  <NavLeaf key={node.key} node={node} activeKey={nav.activeKey} />
                ))}
              </SidebarMenu>
            </SidebarGroup>
          )}
        </SidebarContent>

        <SidebarFooter className="border-sidebar-border border-t px-3 py-2">
          <button
            type="button"
            onClick={() => setAppearance(isDark ? "light" : "dark")}
            className="text-muted-foreground hover:bg-sidebar-hover hover:text-sidebar-foreground rounded-small type-body-sm flex items-center gap-2 px-2 py-1.5 transition-colors"
            aria-label={t("middag.ui.appearance.toggle")}
          >
            <svg
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth={2}
              className="icon-md"
            >
              {isDark ? (
                <circle cx="12" cy="12" r="5" />
              ) : (
                <path d="M21 12.79A9 9 0 1 1 11.21 3 7 7 0 0 0 21 12.79Z" />
              )}
            </svg>
            <span>{isDark ? t("middag.ui.appearance.light") : t("middag.ui.appearance.dark")}</span>
          </button>
        </SidebarFooter>
      </Sidebar>

      {/* Same box as SidebarInset, but a div: SidebarInset renders a <main>, and
          the content area below is the page's only main landmark. */}
      <div
        data-slot="sidebar-inset"
        className="bg-background relative flex w-full min-w-0 flex-1 flex-col"
      >
        {/* The title keeps 10rem. Actions that do not fit beside it go to a line of their own. */}
        <header className="border-border flex min-h-14 shrink-0 flex-wrap items-center gap-x-3 gap-y-2 border-b px-4 py-2">
          <SidebarTrigger className="text-muted-foreground hover:text-foreground" />
          <div className="flex min-w-0 flex-1 basis-40 flex-col">
            {page.breadcrumbs && page.breadcrumbs.length > 0 && (
              <nav
                aria-label="Breadcrumb"
                className="text-muted-foreground type-body-sm flex items-center gap-1"
              >
                {page.breadcrumbs.map((crumb, i) => (
                  <span key={`${crumb.label}-${i}`} className="flex items-center gap-1">
                    {i > 0 && <span aria-hidden="true">/</span>}
                    {crumb.href ? (
                      <TruncatedText asChild>
                        <Link href={crumb.href} className="hover:text-foreground">
                          {renderLabel(crumb.label, t)}
                        </Link>
                      </TruncatedText>
                    ) : (
                      <TruncatedText>{renderLabel(crumb.label, t)}</TruncatedText>
                    )}
                  </span>
                ))}
              </nav>
            )}
            {/* The page title is the level-1 heading. The wrapper carries the
                look; the title element (h1 unless titleAs says otherwise)
                inherits it (tailwind.css resets host h1 styles
                such as Moodle's on [data-slot="page-title"]). */}
            {page.title && (
              <div className="text-foreground type-body min-w-0 font-medium">
                <TruncatedText as={TitleTag} data-slot="page-title">
                  {renderLabel(page.title, t)}
                </TruncatedText>
              </div>
            )}
          </div>

          {/* Contract-declared page actions (Edit, back, …) + account menu. */}
          {(actions.length > 0 || auth?.name) && (
            <div className="ml-auto flex max-w-full flex-wrap items-center justify-end gap-2">
              {actions.map((action, i) => (
                <PageActionButton key={action.id ?? i} action={action} />
              ))}
              {auth?.name ? (
                <HeaderUserMenu auth={auth} logoutUrl={logoutUrl} csrfToken={csrfToken} />
              ) : null}
            </div>
          )}
        </header>

        <main
          id="middag-main-content"
          tabIndex={-1}
          className="flex min-h-0 flex-1 flex-col overflow-auto focus:outline-none"
          aria-live="polite"
          aria-busy="false"
        >
          <HeadingLevelProvider level={TitleTag === "h2" ? 3 : 2}>{children}</HeadingLevelProvider>
        </main>
      </div>

      <InlineEditablePanel />

      <Toaster position="bottom-right" richColors />
    </SidebarProvider>
  );

  return <EditablePanelProvider config={editablePanel ?? {}}>{shell}</EditablePanelProvider>;
}
