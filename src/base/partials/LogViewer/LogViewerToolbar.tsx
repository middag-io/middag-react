/**
 * LogViewerToolbar — filename, line count, raw/parsed toggle, download, copy, close.
 */

import type { ReactElement, ReactNode } from "react";
import { Cancel01Icon, Copy01Icon, Download01Icon } from "@hugeicons/core-free-icons";
import { HugeiconsIcon, type IconSvgElement } from "@hugeicons/react";
import { toast } from "sonner";

import { useTranslation } from "@/i18n/useTranslation";
import { Badge } from "@/primitives/reui/badge";
import { Button } from "@/primitives/reui/button";
import {
  Tooltip,
  TooltipContent,
  TooltipProvider,
  TooltipTrigger,
} from "@/primitives/reui/tooltip";

/**
 * Icon-only toolbar button named by aria-label (middag-react#206): a title
 * alone is never shown to keyboard or touch users. The tooltip repeats the
 * name, so the button drops the tooltip's aria-describedby and a screen reader
 * hears the name once.
 */
function IconAction({ label, children }: { label: string; children: ReactElement }): ReactNode {
  return (
    <Tooltip>
      <TooltipTrigger asChild>{children}</TooltipTrigger>
      <TooltipContent>{label}</TooltipContent>
    </Tooltip>
  );
}

interface LogViewerToolbarProps {
  filename: string;
  totalLines: number;
  downloadUrl: string;
  rawMode: boolean;
  onToggleRaw: () => void;
  rawContent: string;
  onClose?: () => void;
}

export function LogViewerToolbar({
  filename,
  totalLines,
  downloadUrl,
  rawMode,
  onToggleRaw,
  rawContent,
  onClose,
}: LogViewerToolbarProps): ReactElement {
  const { t } = useTranslation();

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(rawContent);
      toast.success(t("middag.ui.log.copied"));
    } catch {
      toast.error(t("middag.ui.log.copy_failed"));
    }
  };

  return (
    <div className="border-border flex items-center gap-2 border-b px-3 py-2">
      <code className="type-body font-medium">{filename}</code>
      <Badge variant="secondary" size="xs">
        {totalLines} {t("middag.ui.log.lines")}
      </Badge>

      <div className="flex-1" />

      <Button variant="ghost" size="xs" onClick={onToggleRaw}>
        {rawMode ? t("middag.ui.log.parsed") : t("middag.ui.log.raw")}
      </Button>
      <TooltipProvider>
        <IconAction label={t("middag.ui.log.copy")}>
          <Button
            variant="ghost"
            size="icon-xs"
            onClick={handleCopy}
            aria-label={t("middag.ui.log.copy")}
            aria-describedby={undefined}
          >
            <HugeiconsIcon icon={Copy01Icon as unknown as IconSvgElement} className="size-3.5" />
          </Button>
        </IconAction>
        <IconAction label={t("middag.ui.log.download")}>
          <Button
            variant="ghost"
            size="icon-xs"
            asChild
            aria-label={t("middag.ui.log.download")}
            aria-describedby={undefined}
          >
            <a href={downloadUrl} target="_blank" rel="noopener noreferrer">
              <HugeiconsIcon
                icon={Download01Icon as unknown as IconSvgElement}
                className="size-3.5"
              />
            </a>
          </Button>
        </IconAction>
        {onClose && (
          <IconAction label={t("middag.ui.close")}>
            <Button
              variant="ghost"
              size="icon-xs"
              onClick={onClose}
              aria-label={t("middag.ui.close")}
              aria-describedby={undefined}
            >
              <HugeiconsIcon
                icon={Cancel01Icon as unknown as IconSvgElement}
                className="size-3.5"
              />
            </Button>
          </IconAction>
        )}
      </TooltipProvider>
    </div>
  );
}
