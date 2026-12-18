/**
 * TruncatedText — one line of text cut with an ellipsis that can still be read
 * whole.
 *
 * A `truncate` line hides the end of a long name, and nothing on screen gave it
 * back (middag-react#206). This renders the same line and, only when the text
 * is actually cut, shows the whole text in a tooltip on hover and on keyboard
 * focus (when the element can take the focus, such as a link). A text that
 * fits shows no tooltip. Screen readers already read the whole text, so the
 * tooltip is not announced a second time.
 *
 * Used where the decision of the design owner asks for it: page titles,
 * breadcrumbs, names in cards and options in pickers. Table cells use a plain
 * `title` instead, so a table does not get a focus stop per cell.
 *
 * `as` picks the element (a `span` by default); `asChild` renders the caller's
 * own element (a link, for instance) through a Slot.
 */

import {
  isValidElement,
  useRef,
  useState,
  type ElementType,
  type HTMLAttributes,
  type ReactElement,
  type ReactNode,
} from "react";
import { Slot } from "radix-ui";

import { cn } from "@/lib/utils";
import {
  Tooltip,
  TooltipContent,
  TooltipProvider,
  TooltipTrigger,
} from "@/primitives/reui/tooltip";

export interface TruncatedTextProps extends HTMLAttributes<HTMLElement> {
  /** Element to render. Default "span". Ignored with `asChild`. */
  as?: ElementType;
  /** Render the single child element instead (a link, for instance). */
  asChild?: boolean;
  /** What the tooltip shows. Defaults to the children. */
  tooltip?: ReactNode;
  children: ReactNode;
}

/** True when the line is wider than its box, i.e. the ellipsis is showing. */
function isCut(element: HTMLElement | null): boolean {
  return element != null && element.scrollWidth > element.clientWidth;
}

export function TruncatedText({
  as: Element = "span",
  asChild = false,
  tooltip,
  className,
  children,
  ...props
}: TruncatedTextProps): ReactElement {
  // Radix types the trigger as a button; with asChild it is the element below.
  const ref = useRef<HTMLButtonElement>(null);
  const [open, setOpen] = useState(false);
  const Comp: ElementType = asChild ? Slot.Root : Element;
  // With asChild the child is an element (a link): the tooltip shows its text.
  const text =
    asChild && isValidElement<{ children?: ReactNode }>(children)
      ? children.props.children
      : children;

  return (
    <TooltipProvider>
      <Tooltip open={open} onOpenChange={(next) => setOpen(next && isCut(ref.current))}>
        <TooltipTrigger asChild ref={ref}>
          <Comp
            data-slot="truncated-text"
            className={cn("truncate", className)}
            {...props}
            // The tooltip repeats the text a screen reader already reads.
            aria-describedby={undefined}
          >
            {children}
          </Comp>
        </TooltipTrigger>
        <TooltipContent>{tooltip ?? text}</TooltipContent>
      </Tooltip>
    </TooltipProvider>
  );
}
