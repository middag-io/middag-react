import { useId, type ReactElement } from "react";
import { ArrowRight01Icon } from "@hugeicons/core-free-icons";
import { HugeiconsIcon } from "@hugeicons/react";

import { PageLink } from "@/engine/PageLinks";
import { useTranslation } from "@/i18n/useTranslation";
import { cn } from "@/lib/utils";
import { Button } from "@/primitives/reui/button";

/**
 * The control that opens a clickable row or card. A click anywhere on it is a
 * shortcut for the mouse; this link or button is what the keyboard reaches and
 * what a screen reader announces, as "Open" and the text of the first cell. It
 * appears only while it has the focus (rule in tailwind.css: a host's own
 * unlayered .sr-only would keep it clipped).
 *
 * The name puts two labels side by side, and is not a sentence made of pieces:
 * the word of the action, and the cell as the person sees it. A sentence with
 * a place for the value would need the value as text, and a cell may draw a
 * badge or a date. This is the technique ARIA9 of the W3C:
 * https://www.w3.org/WAI/WCAG22/Techniques/aria/ARIA9
 */
export function RowOpenControl<TData>({
  row,
  href,
  nameId,
  onOpen,
  inCell = false,
  pressed,
}: {
  row: TData;
  href?: string;
  /** Id of the element whose text names the row. */
  nameId: string;
  onOpen: (row: TData) => void;
  /** In a table cell it is an arrow at the end, so that it does not cover the text. */
  inCell?: boolean;
  /** Whether what it opens is this one, where one stays open beside the list. */
  pressed?: boolean;
}): ReactElement {
  const { t } = useTranslation();
  const id = useId();
  const shared = {
    id,
    "data-slot": "row-open",
    "aria-label": t("middag.ui.table.open_row"),
    "aria-labelledby": `${id} ${nameId}`,
  };
  const content = inCell ? (
    <HugeiconsIcon icon={ArrowRight01Icon} strokeWidth={2} aria-hidden="true" />
  ) : (
    t("middag.ui.table.open_row")
  );

  return (
    <Button
      variant="outline"
      size={inCell ? "icon-xs" : "xs"}
      asChild
      className={cn(
        "bg-background dark:bg-background",
        inCell ? "absolute top-1/2 right-1 -translate-y-1/2" : "h-6 px-2",
      )}
    >
      {href ? (
        <PageLink {...shared} href={href} onClick={(e) => e.stopPropagation()}>
          {content}
        </PageLink>
      ) : (
        <button
          {...shared}
          type="button"
          aria-pressed={pressed}
          onClick={(e) => {
            e.stopPropagation();
            onOpen(row);
          }}
        >
          {content}
        </button>
      )}
    </Button>
  );
}
