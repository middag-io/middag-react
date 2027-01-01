import { cva, type VariantProps } from "class-variance-authority";
import { Slot } from "radix-ui";

import { cn } from "@/lib/utils";
import { useThemeOverrides } from "@/base/theme/theme-context";
import type { BadgeOverrides } from "@/base/theme/theme-registry";

/**
 * Solid variants pair a fill with its `*-foreground` token; `*-light` and
 * `*-outline` variants use the `*-text` status tokens, which keep WCAG AA on
 * the tints and the canvas in light and dark mode (scripts/check-contrast.mjs).
 */
const badgeVariants = cva(
  "relative inline-flex shrink-0 items-center justify-center w-fit border border-transparent font-medium whitespace-nowrap outline-none transition-shadow focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-1 focus-visible:ring-offset-background disabled:pointer-events-none disabled:opacity-50 [&_svg]:pointer-events-none [&_svg]:shrink-0 [&_svg:not([class*=size-])]:size-3",
  {
    variants: {
      variant: {
        default: "bg-primary text-primary-foreground",
        outline: "border-border bg-transparent dark:bg-input/32",
        secondary: "bg-secondary text-secondary-foreground",
        info: "bg-info text-info-foreground",
        success: "bg-success text-success-foreground",
        warning: "bg-warning text-warning-foreground",
        destructive: "bg-destructive text-destructive-foreground",
        invert: "bg-invert text-invert-foreground",
        "primary-light":
          "bg-primary/10 border-none text-primary",
        "warning-light":
          "bg-warning/10 border-none text-warning-text dark:bg-warning/20",
        "success-light":
          "bg-success/10 border-none text-success-text dark:bg-success/20",
        "info-light":
          "bg-info/10 border-none text-info-text dark:bg-info/20",
        "destructive-light":
          "bg-destructive/10 border-none text-destructive-text dark:bg-destructive/20",
        "invert-light":
          "bg-invert/10 border-none text-foreground dark:bg-invert/20",
        "primary-outline":
          "bg-background border-border text-primary dark:bg-input/30",
        "warning-outline":
          "bg-background border-border text-warning-text dark:bg-input/30",
        "success-outline":
          "bg-background border-border text-success-text dark:bg-input/30",
        "info-outline":
          "bg-background border-border text-info-text dark:bg-input/30",
        "destructive-outline":
          "bg-background border-border text-destructive-text dark:bg-input/30",
        "invert-outline":
          "bg-background border-border text-invert dark:bg-input/30",
      },
      size: {
        xs: "px-1 py-0.25 text-[0.6rem] leading-none h-4 min-w-4 gap-1",
        sm: "px-1 py-0.25 text-[0.625rem] leading-none h-4.5 min-w-4.5 gap-1",
        default: "px-1.25 py-0.5 text-xs h-5 min-w-5 gap-1",
        lg: "px-1.5 py-0.5 text-xs h-5.5 min-w-5.5 gap-1",
        xl: "px-2 py-0.75 text-sm h-6 min-w-6 gap-1.5",
      },
      /** `default`: per-theme radius. `full`: max radius per theme (Lyra stays `rounded-none`). */
      radius: {
        default: "rounded-4xl",
        full: "rounded-full",
        small: "rounded-small",
      },
    },
    defaultVariants: {
      variant: "default",
      size: "default",
      radius: "default",
    },
  },
);

type BadgeVariant = NonNullable<VariantProps<typeof badgeVariants>["variant"]>;

interface BadgeProps
  extends React.ComponentProps<"span">, VariantProps<typeof badgeVariants> {
  asChild?: boolean;
  /** The variant of this place, when nobody asks for one in `variant`. The theme keeps its tone and changes its style. */
  defaultVariant?: BadgeVariant;
}

/** The same tone in the style of the theme: `success` is `success-outline` or `success-light`. */
function inStyle(variant: BadgeVariant, style: BadgeOverrides["variant"]): BadgeVariant {
  if (style === "default") return variant;
  const tone = variant.replace(/-(light|outline)$/, "");
  const suffix = style === "outline" ? "outline" : "light";
  // The neutral tones: the fill of `invert` cannot be read as a text in dark mode.
  if (tone === "secondary" || tone === "outline" || tone === "invert")
    return style === "outline" ? "outline" : "invert-light";
  return `${tone === "default" ? "primary" : tone}-${suffix}` as BadgeVariant;
}

function Badge({
  className,
  variant: asked,
  defaultVariant = "default",
  size,
  radius: askedRadius,
  asChild = false,
  ...props
}: BadgeProps) {
  const Comp = asChild ? Slot.Root : "span";
  const { badge } = useThemeOverrides();
  const variant = asked === undefined ? inStyle(defaultVariant, badge.variant) : asked;
  const radius = askedRadius === undefined && !badge.rounded ? "small" : askedRadius;

  return (
    <Comp
      data-slot="badge"
      className={cn(badgeVariants({ variant, size, radius, className }))}
      {...props}
    />
  );
}

// badgeVariants is public API (styles other elements as badges), as upstream ReUI has it.
// eslint-disable-next-line react-refresh/only-export-components
export { Badge, badgeVariants, type BadgeProps };
