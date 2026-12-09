/**
 * Bleed — named negative space instead of a loose negative margin.
 *
 * Lets the content bleed through the parent's padding. Use the same space step
 * as the parent's padding: in a Card padded with --space-6, `<Bleed inline="6">`
 * takes an image to the edges.
 */

import type { ComponentProps, ReactElement } from "react";

import { cn } from "@/lib/utils";

/** Steps of the space scale (--space-*) that Bleed accepts. */
export type BleedSpace = "1" | "2" | "3" | "4" | "5" | "6" | "8";

export interface BleedProps extends ComponentProps<"div"> {
  /** Bleeds to both sides. */
  inline?: BleedSpace;
  /** Bleeds upward. */
  blockStart?: BleedSpace;
  /** Bleeds downward. */
  blockEnd?: BleedSpace;
}

const negative = (step?: BleedSpace): string | undefined =>
  step ? `calc(var(--space-${step}) * -1)` : undefined;

export function Bleed({
  inline,
  blockStart,
  blockEnd,
  className,
  style,
  ...props
}: BleedProps): ReactElement {
  return (
    <div
      data-slot="bleed"
      className={cn(className)}
      style={{
        marginInline: negative(inline),
        marginBlockStart: negative(blockStart),
        marginBlockEnd: negative(blockEnd),
        ...style,
      }}
      {...props}
    />
  );
}
