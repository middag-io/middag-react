/**
 * FormSection — collapsible fieldset container for form groups.
 *
 * Does not render fields — receives them as children.
 */

import { useState, type ReactElement, type ReactNode } from "react";
import { ArrowDown01Icon, ArrowRight01Icon } from "@hugeicons/core-free-icons";
import { HugeiconsIcon } from "@hugeicons/react";

import {
  deeperHeadingLevel,
  HeadingLevelProvider,
  useHeadingLevel,
  type HeadingLevel,
} from "@/base/utils/heading-level";
import { useTranslation } from "@/i18n/useTranslation";
import { cn } from "@/lib/utils";
import { Button } from "@/primitives/reui/button";

export interface FormSectionProps {
  id: string;
  title?: string;
  description?: string;
  children: ReactNode;
  defaultCollapsed?: boolean;
  hasErrors?: boolean;
  errorCount?: number;
  /**
   * Level of the title, a heading that holds the button. By default it is
   * computed from the position on the page. What is inside goes one level deeper.
   */
  headingLevel?: HeadingLevel;
}

export function FormSection({
  id,
  title,
  description,
  children,
  defaultCollapsed = false,
  hasErrors = false,
  errorCount,
  headingLevel,
}: FormSectionProps): ReactElement {
  const { t } = useTranslation();
  const [collapsed, setCollapsed] = useState(defaultCollapsed && !hasErrors);
  const contentId = `${id}-content`;
  const level = useHeadingLevel(headingLevel);
  const Heading = `h${level}` as const;
  const expanded = !collapsed || hasErrors;

  return (
    <fieldset className="border-border rounded-medium space-y-5 border p-6">
      {title && <legend className="sr-only">{title}</legend>}

      {title && (
        <div className="-mt-2 flex items-center justify-between">
          <Heading className="flex">
            <Button
              type="button"
              variant="ghost"
              defaultSize="sm"
              onClick={() => !hasErrors && setCollapsed(!collapsed)}
              aria-expanded={expanded}
              aria-controls={contentId}
              className="-ml-2 flex items-center gap-2 px-2"
              disabled={hasErrors}
            >
              <HugeiconsIcon
                icon={expanded ? ArrowDown01Icon : ArrowRight01Icon}
                className="icon-sm"
              />
              <span className="text-foreground type-heading-md">{title}</span>
            </Button>
          </Heading>

          {hasErrors && errorCount !== undefined && errorCount > 0 && (
            <span className="text-destructive type-body-sm">
              ({t("middag.ui.form.error", { count: errorCount })})
            </span>
          )}
        </div>
      )}

      {description && expanded && (
        <p className="text-muted-foreground type-body-sm">{description}</p>
      )}

      <div
        id={contentId}
        className={cn(
          "duration-moderate space-y-5 transition-[opacity,height] ease-[var(--ease-default)]",
          expanded ? "opacity-100" : "hidden opacity-0",
        )}
      >
        <HeadingLevelProvider level={title ? deeperHeadingLevel(level) : level}>
          {children}
        </HeadingLevelProvider>
      </div>
    </fieldset>
  );
}
