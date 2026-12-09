/**
 * InputPlain — the Input without border, background or focus ring.
 *
 * For very specific cases only: the search field of a command palette, or a
 * field inside a frame that already shows focus. Focus stays visible through
 * the blinking text caret. Use it only where the field is the single focus of
 * its area.
 */

import type { ComponentProps, ReactElement } from "react";

import { cn } from "@/lib/utils";
import { Input } from "@/primitives/reui/input";

export type InputPlainProps = ComponentProps<typeof Input>;

export function InputPlain({ className, ...props }: InputPlainProps): ReactElement {
  return (
    <Input
      data-focus-ring="none"
      className={cn(
        "h-auto border-0 bg-transparent px-0 shadow-none dark:bg-transparent",
        "focus-visible:border-transparent focus-visible:ring-0",
        className,
      )}
      {...props}
    />
  );
}
