/**
 * EmptyPlaceholder — contextual empty state with icon, title, description, and CTA.
 *
 * Variants: first_use, no_results, error, permission, compact, inline.
 */

import { lazy, Suspense, type ReactElement } from "react";
import { ArrowRight02Icon, Cancel01Icon, InboxIcon, LockIcon } from "@hugeicons/core-free-icons";
import { HugeiconsIcon } from "@hugeicons/react";

import { Spot, type SpotProps } from "@/base/partials/Spot";
import { useHeadingLevel, type HeadingLevel } from "@/base/utils/heading-level";
import { getIcon } from "@/base/utils/icons";
import { PageLink } from "@/engine/PageLinks";
import { usePrefersReducedMotion } from "@/lib/hooks/use-prefers-reduced-motion";
import { cn } from "@/lib/utils";
import { Button } from "@/primitives/reui/button";

const DotLottieReact = lazy(() =>
  import("@lottiefiles/dotlottie-react").then((m) => ({
    default: m.DotLottieReact,
  })),
);

export type EmptyPlaceholderVariant =
  | "first_use"
  | "no_results"
  | "error"
  | "permission"
  | "compact"
  | "inline";

export interface EmptyPlaceholderCTA {
  label: string;
  href?: string;
  onClick?: () => void;
  intent?: "primary" | "secondary";
  isLoading?: boolean;
}

export interface EmptyPlaceholderProps {
  variant?: EmptyPlaceholderVariant;
  icon?: string;
  /** Lottie JSON animation URL. Replaces the icon when provided. */
  lottieUrl?: string;
  title: string;
  /** A second line under the title, quieter. */
  subtitle?: string;
  description?: string;
  cta?: EmptyPlaceholderCTA;
  ctaSecondary?: { label: string; href: string };
  /** Level of the title. By default it is computed from the position on the page. */
  headingLevel?: HeadingLevel;
}

// design-tokens-ignore: the empty-state icon (32–56px) is an illustration, not an icon, so it
// stays above the icon scale (icon-xs … icon-xl); decision of 25/12/2026.
const VARIANT_CONFIG: Record<
  EmptyPlaceholderVariant,
  { iconSize: number; padding: string; maxDescWidth: string }
> = {
  first_use: {
    iconSize: 56,
    padding: "py-20",
    maxDescWidth: "max-w-[380px]",
  },
  no_results: {
    iconSize: 32,
    padding: "py-12",
    maxDescWidth: "max-w-[360px]",
  },
  error: { iconSize: 48, padding: "py-16", maxDescWidth: "max-w-[400px]" },
  permission: { iconSize: 48, padding: "py-16", maxDescWidth: "max-w-[400px]" },
  compact: { iconSize: 48, padding: "py-10", maxDescWidth: "max-w-[360px]" },
  inline: { iconSize: 32, padding: "py-6", maxDescWidth: "max-w-[320px]" },
};

/**
 * Illustration of each variant when no custom `icon` is given: one concept per
 * variant, in color where it marks a moment (first use, error) and neutral for
 * everyday states.
 */
const SPOT: Record<EmptyPlaceholderVariant, SpotProps> = {
  first_use: { name: "empty", tone: "color", size: 112 },
  no_results: { name: "no-results", tone: "neutral", size: 72 },
  error: { name: "error", tone: "color", size: 96 },
  permission: { name: "no-access", tone: "neutral", size: 96 },
  compact: { name: "empty", tone: "neutral", size: 88 },
  inline: { name: "empty", tone: "neutral", size: 56 },
};

function resolveIcon(variant: EmptyPlaceholderVariant, iconName?: string) {
  if (variant === "error") return Cancel01Icon;
  if (variant === "permission") return LockIcon;
  if (iconName) return getIcon(iconName);
  return InboxIcon;
}

function resolveIconColor(variant: EmptyPlaceholderVariant): string {
  if (variant === "error") return "text-destructive";
  return "text-muted-foreground/50";
}

export function EmptyPlaceholder({
  variant = "first_use",
  icon,
  lottieUrl,
  title,
  subtitle,
  description,
  cta,
  ctaSecondary,
  headingLevel,
}: EmptyPlaceholderProps): ReactElement {
  const Heading = `h${useHeadingLevel(headingLevel)}` as const;
  const config = VARIANT_CONFIG[variant];
  const iconData = resolveIcon(variant, icon);
  const iconColor = resolveIconColor(variant);
  const showCTA = variant !== "permission" && cta;
  const lottieSize = config.iconSize * 1.8;
  // The canvas animation ignores the CSS reduced-motion rule: with reduced
  // motion it shows its first frame and does not play or loop.
  const prefersReducedMotion = usePrefersReducedMotion();

  return (
    <div
      role="status"
      aria-live="polite"
      className={cn("flex flex-col items-center text-center", config.padding)}
    >
      {lottieUrl ? (
        <Suspense
          fallback={<div style={{ width: lottieSize, height: lottieSize }} className="mb-4" />}
        >
          <DotLottieReact
            src={lottieUrl}
            loop={!prefersReducedMotion}
            autoplay={!prefersReducedMotion}
            style={{ width: lottieSize, height: lottieSize }}
            className="mb-4"
          />
        </Suspense>
      ) : icon ? (
        <HugeiconsIcon
          icon={iconData}
          size={config.iconSize}
          className={cn(iconColor, "mb-4")}
          aria-hidden="true"
        />
      ) : (
        <Spot {...SPOT[variant]} className="mb-4" />
      )}

      <Heading className="text-foreground type-heading-sm">{title}</Heading>
      {subtitle && <p className="text-muted-foreground type-body-sm mt-1">{subtitle}</p>}

      {description && (
        <p className={cn("text-secondary-foreground type-body mt-1.5", config.maxDescWidth)}>
          {description}
        </p>
      )}

      {showCTA && (
        <div className="mt-5 flex flex-col items-center gap-3 sm:flex-row">
          {cta.href ? (
            <Button
              variant={cta.intent === "secondary" ? "outline" : "default"}
              disabled={cta.isLoading}
              asChild
            >
              <PageLink href={cta.href}>{cta.label}</PageLink>
            </Button>
          ) : (
            <Button
              variant={cta.intent === "secondary" ? "outline" : "default"}
              onClick={cta.onClick}
              disabled={cta.isLoading}
            >
              {cta.label}
            </Button>
          )}
        </div>
      )}

      {ctaSecondary && (
        <PageLink
          href={ctaSecondary.href}
          className="text-info-text type-body-sm mt-3 inline-flex items-center gap-1 hover:underline"
        >
          {ctaSecondary.label}
          {/* Library icon, not the → character: it follows the text size and color. */}
          <HugeiconsIcon
            icon={ArrowRight02Icon}
            size="1em"
            aria-hidden="true"
            data-slot="empty-placeholder-arrow"
          />
        </PageLink>
      )}
    </div>
  );
}
