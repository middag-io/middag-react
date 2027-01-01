/**
 * TabsBlock — composite block that organizes inner blocks into tabs.
 *
 * Each tab contains an array of BlockDescriptors rendered via the block registry.
 * Uses ReUI Tabs, with a line (2px, primary) unless the theme has another variant;
 * the active tab has font-weight 500.
 *
 * A tab is drawn when it is opened for the first time, and stays while another one
 * is open: hidden, out of the reach of the keyboard, and with what was typed in it.
 *
 * A block of a tab shows its title and its subtitle, as in a layout. A title equal
 * to the name of the tab is not drawn again.
 *
 * @see DESIGN.md §P1 — Tabs
 */

import {
  useContext,
  useMemo,
  useState,
  useSyncExternalStore,
  type ReactElement,
  type ReactNode,
} from "react";

import { HiddenPart } from "@/base/context/HiddenPart";
import { UnsavedScope } from "@/base/context/UnsavedScope";
import { TitledBlock } from "@/base/partials/BlockHeading";
import { NavErrorBoundary } from "@/base/partials/NavErrorBoundary";
import { SlidingTabsList } from "@/base/partials/SlidingTabsList";
import { useThemeOverrides } from "@/base/theme/theme-context";
import type { TabsBlockData } from "@/contracts/block-data";
import type { BlockDescriptor } from "@/contracts/page-contract";
import { isLazyBlock, LazyBlock } from "@/engine/LazyBlock";
import { resolveBlock } from "@/engine/registries";
import type { BlockProps } from "@/engine/registries";
import { renderLabel } from "@/i18n/render-label";
import { useTranslation } from "@/i18n/useTranslation";
import { onUnsavedChange, type UnsavedHolder } from "@/lib/unsaved";
import { cn } from "@/lib/utils";
import { Tabs, TabsContent, TabsTrigger } from "@/primitives/reui/tabs";

function UnknownBlock({ type }: { type: string }): ReactElement {
  const { t } = useTranslation();
  return (
    <div className="border-border text-muted-foreground rounded-small type-body border border-dashed p-2">
      {t("middag.ui.block.unknown_type")}{" "}
      <code className="bg-muted rounded-small type-code-inline px-1.5 py-px">{type}</code>
    </div>
  );
}

function renderInnerBlock(block: BlockDescriptor): ReactElement | null {
  const Block = resolveBlock(block.type);

  if (!Block) {
    return <UnknownBlock key={block.key} type={block.type} />;
  }

  if (isLazyBlock(block)) {
    return (
      <NavErrorBoundary key={block.key}>
        <LazyBlock block={block} Component={Block} />
      </NavErrorBoundary>
    );
  }

  return (
    <NavErrorBoundary key={block.key}>
      <Block block={block} />
    </NavErrorBoundary>
  );
}

/** The content of a tab that was opened. While another one is open it stays, hidden, with what was typed in it. */
function TabPart({
  hidden,
  scope,
  children,
}: {
  hidden: boolean;
  scope: Set<UnsavedHolder>;
  children: ReactNode;
}): ReactElement {
  const around = useContext(UnsavedScope);
  const hiddenAround = useContext(HiddenPart);
  const scopes = useMemo(() => [...around, scope], [around, scope]);
  return (
    <HiddenPart.Provider value={hidden || hiddenAround}>
      <UnsavedScope.Provider value={scopes}>{children}</UnsavedScope.Provider>
    </HiddenPart.Provider>
  );
}

/** Says that a form in the tab has something typed and not saved. */
function UnsavedMark({ scope }: { scope: Set<UnsavedHolder> }): ReactElement | null {
  const { t } = useTranslation();
  const unsaved = useSyncExternalStore(onUnsavedChange, () => scope.size > 0);
  if (!unsaved) return null;
  return (
    <span className="bg-warning rounded-round size-2 shrink-0">
      <span className="sr-only">{t("middag.ui.form.dirty_title")}</span>
    </span>
  );
}

export function TabsBlock({ block }: BlockProps<TabsBlockData>): ReactElement {
  const { t } = useTranslation();
  const { tabs, defaultTab } = block.data;
  const theme = useThemeOverrides().tabs;
  const variant = theme.variant === "auto" ? "line" : theme.variant;
  const line = variant === "line";
  const [open, setOpen] = useState(defaultTab ?? tabs[0]?.id);
  const [opened, setOpened] = useState(() => new Set([open]));
  const [scopes] = useState(() => new Map<string, Set<UnsavedHolder>>());
  const scopeOf = (id: string) => {
    const scope = scopes.get(id) ?? new Set<UnsavedHolder>();
    scopes.set(id, scope);
    return scope;
  };

  if (tabs.length === 0) {
    return <div />;
  }

  return (
    <Tabs
      value={open}
      onValueChange={(id) => {
        setOpen(id);
        setOpened((before) => new Set(before).add(id));
      }}
      className="w-full"
    >
      <SlidingTabsList
        variant={variant}
        className={cn(line && "border-border w-full justify-start border-b")}
        indicatorClassName={line ? "bg-(--text-color-primary)" : undefined}
      >
        {tabs.map((tab) => (
          <TabsTrigger
            key={tab.id}
            value={tab.id}
            disabled={tab.disabled ?? false}
            className={cn(
              "type-body disabled:opacity-disabled px-4 disabled:pointer-events-none data-[state=active]:font-medium",
              line &&
                "data-[state=active]:text-primary py-3 data-[state=active]:after:bg-(--text-color-primary)",
            )}
          >
            {renderLabel(tab.label, t)}
            <UnsavedMark scope={scopeOf(tab.id)} />
          </TabsTrigger>
        ))}
      </SlidingTabsList>

      {tabs.map((tab) => (
        <TabsContent
          key={tab.id}
          value={tab.id}
          forceMount
          hidden={tab.id !== open}
          className="mt-4 space-y-6"
        >
          {/* tab.blocks is the generated wire BlockDescriptor (data: object | []);
              renderInnerBlock takes the composed page-contract BlockDescriptor
              (data: Record<string, unknown>). Same runtime JSON shape — the
              generated union's `[]` arm only exists for the empty-object wire
              case, which is not representable as Record<string, unknown> at
              the type level. */}
          {opened.has(tab.id) && (
            <TabPart hidden={tab.id !== open} scope={scopeOf(tab.id)}>
              {(tab.blocks as unknown as BlockDescriptor[]).map((inner) => (
                <div key={inner.key}>
                  <TitledBlock
                    block={inner}
                    renderBlock={renderInnerBlock}
                    nameAbove={renderLabel(tab.label, t)}
                  />
                </div>
              ))}
            </TabPart>
          )}
        </TabsContent>
      ))}
    </Tabs>
  );
}
