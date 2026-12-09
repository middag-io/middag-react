/**
 * Banner — a full-width bar at the top of the app for problems that affect the
 * whole system (data loss, a feature down, a notice for everyone).
 *
 * Only for what is critical, one at a time, at the top of the screen, pushing
 * the content down (it does not float over it). Short text, never truncated.
 */

import type { ReactElement, ReactNode } from "react";
import { Info, OctagonX, TriangleAlert } from "lucide-react";

import { useTranslation } from "@/i18n/useTranslation";
import { cn } from "@/lib/utils";

export type BannerVariant = "error" | "warning" | "info";

export interface BannerProps {
  variant?: BannerVariant;
  children: ReactNode;
  /** One optional link or button, e.g. "Renew license". */
  action?: ReactNode;
  className?: string;
}

const VARIANTS: Record<BannerVariant, { className: string; icon: typeof Info; label: string }> = {
  error: {
    className: "bg-destructive text-destructive-foreground",
    icon: OctagonX,
    label: "middag.ui.banner.error",
  },
  warning: {
    className: "bg-warning text-warning-foreground",
    icon: TriangleAlert,
    label: "middag.ui.banner.warning",
  },
  info: {
    className: "bg-invert text-invert-foreground",
    icon: Info,
    label: "middag.ui.banner.info",
  },
};

export function Banner({
  variant = "warning",
  children,
  action,
  className,
}: BannerProps): ReactElement {
  const { t } = useTranslation();
  const v = VARIANTS[variant] ?? VARIANTS.warning;
  const Icon = v.icon;

  return (
    <div
      data-slot="banner"
      data-variant={variant}
      role={variant === "error" ? "alert" : "status"}
      className={cn(
        "flex w-full flex-wrap items-center justify-center gap-x-3 gap-y-1 px-4 py-2.5 text-center",
        "type-label",
        v.className,
        className,
      )}
    >
      <Icon aria-hidden className="size-4 shrink-0" />
      <span className="sr-only">{t(v.label)}:</span>
      <span>{children}</span>
      {action && <span className="[&_a]:underline [&_a]:underline-offset-2">{action}</span>}
    </div>
  );
}
