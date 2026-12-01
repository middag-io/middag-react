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

import { type ReactElement } from "react";

import { NavErrorBoundary } from "@/base/shell/partials/NavErrorBoundary";
import type { BlockDescriptor } from "@/contracts/page-contract";
import { isLazyBlock, LazyBlock } from "@/engine/LazyBlock";
import { resolveBlock } from "@/engine/registries";
import { useTranslation } from "@/i18n/useTranslation";
import { cn } from "@/lib/utils";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/primitives/reui/dialog";

/** Width the contract may ask for. What each one means is decided here. */
export type ContentDialogSize = "sm" | "md" | "lg" | "full";

const SIZE_CLASS: Record<ContentDialogSize, string> = {
  sm: "sm:max-w-md",
  md: "sm:max-w-2xl",
  lg: "sm:max-w-4xl",
  full: "sm:max-w-[min(72rem,calc(100vw-4rem))]",
};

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
    <div className="border-border text-muted-foreground rounded-md border border-dashed p-2 text-sm">
      {t("middag.ui.block.unknown_type")}{" "}
      <code className="bg-muted rounded-[3px] px-1.5 py-px font-mono text-xs">{type}</code>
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
  size = "md",
}: ContentDialogProps): ReactElement {
  const { t } = useTranslation();

  return (
    <Dialog
      open={open}
      onOpenChange={(isOpen) => {
        if (!isOpen) onClose();
      }}
    >
      <DialogContent className={cn(SIZE_CLASS[size], "max-h-[85vh] overflow-hidden")}>
        <DialogHeader>
          <DialogTitle>{title ?? t("middag.ui.content_dialog.title")}</DialogTitle>
        </DialogHeader>

        {/* The body scrolls, not the dialog: a reference guide is long, and a
            dialog that grows past the viewport takes its own header with it. */}
        <div className="max-h-[70vh] space-y-6 overflow-y-auto">{blocks.map(renderBlock)}</div>
      </DialogContent>
    </Dialog>
  );
}
