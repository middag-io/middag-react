/**
 * ContentDialog — a modal whose body is blocks.
 *
 * The sibling of `ConfirmationDialog`, and deliberately not the same thing.
 * A confirmation asks a question and renders its message as TEXT, because that
 * message is interpolated with row data before it arrives and injecting it as
 * HTML turned a user-typed field into live DOM. That is the right call, and it
 * left consumers with nothing to reach for when they had something to SHOW
 * rather than something to ask — so they reached for the confirmation anyway
 * and pushed markup through it, which now renders as the tags it is made of.
 *
 * This component is that missing surface. The body is blocks, resolved through
 * the same registry a region uses, so each one keeps whatever sanitizing and
 * styling it already applies to its type — `markdown_panel` still goes through
 * `rehype-sanitize`. No markup crosses the boundary as a string.
 */

import { useContext, useMemo, useState, type ReactElement } from "react";

import { UnsavedScope } from "@/base/context/UnsavedScope";
import { useReturnFocus } from "@/base/hooks/useReturnFocus";
import { TitledBlock } from "@/base/partials/BlockHeading";
import { DialogBody } from "@/base/partials/DialogBody";
import { NavErrorBoundary } from "@/base/partials/NavErrorBoundary";
import { HeadingLevelProvider } from "@/base/utils/heading-level";
import { dialogSizeClass } from "@/base/utils/size";
import type { Size } from "@/contracts/generated";
import type { BlockDescriptor } from "@/contracts/page-contract";
import { isLazyBlock, LazyBlock } from "@/engine/LazyBlock";
import { resolveBlock } from "@/engine/registries";
import { useTranslation } from "@/i18n/useTranslation";
import type { UnsavedHolder } from "@/lib/unsaved";
import { cn } from "@/lib/utils";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/primitives/reui/dialog";

/**
 * Width the contract may ask for (open vocabulary). What each one means is
 * decided in the shared size helper; an unknown size gets the default width.
 */
export type ContentDialogSize = Size;

export interface ContentDialogProps {
  open: boolean;
  onClose: () => void;
  /** Heading. Already resolved to a string by the caller. */
  title?: string;
  /** Body, in order. */
  blocks: BlockDescriptor[];
  size?: ContentDialogSize;
}

function UnknownBlock({ type }: { type: string }): ReactElement {
  const { t } = useTranslation();

  return (
    <div className="border-border text-muted-foreground rounded-small type-body border border-dashed p-2">
      {t("middag.ui.block.unknown_type")}{" "}
      <code className="bg-muted rounded-small type-code-inline px-1.5 py-px">{type}</code>
    </div>
  );
}

function renderBlock(block: BlockDescriptor): ReactElement {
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

export function ContentDialog({
  open,
  onClose,
  title,
  blocks,
  size,
}: ContentDialogProps): ReactElement {
  const { t } = useTranslation();
  const returnFocus = useReturnFocus(open);
  const [unsavedInside] = useState(() => new Set<UnsavedHolder>());
  const around = useContext(UnsavedScope);
  const scopes = useMemo(() => [...around, unsavedInside], [around, unsavedInside]);

  return (
    <Dialog
      open={open}
      onOpenChange={(isOpen) => {
        if (isOpen) return;
        // A form inside asks before its text goes away with the dialog.
        const [unsaved] = unsavedInside;
        if (unsaved) unsaved.ask(onClose);
        else onClose();
      }}
    >
      <DialogContent
        className={cn(dialogSizeClass(size), "flex max-h-[85vh] flex-col")}
        onCloseAutoFocus={returnFocus}
      >
        <DialogHeader>
          <DialogTitle>{title ?? t("middag.ui.content_dialog.title")}</DialogTitle>
        </DialogHeader>

        {/* The body scrolls, not the dialog: a reference guide is long, and a
            dialog that grows past the viewport takes its own header with it. */}
        <DialogBody className="space-y-6">
          {/* The dialog title is an h2, wherever the dialog was opened from. */}
          <UnsavedScope.Provider value={scopes}>
            <HeadingLevelProvider level={3}>
              {blocks.map((block) => (
                <div key={block.key}>
                  <TitledBlock block={block} renderBlock={renderBlock} />
                </div>
              ))}
            </HeadingLevelProvider>
          </UnsavedScope.Provider>
        </DialogBody>
      </DialogContent>
    </Dialog>
  );
}
