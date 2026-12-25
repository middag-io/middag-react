/**
 * LoadingButton — the Button with a loading state.
 *
 * While `loading` is true the button shows a spinner and a text side by side
 * (`loadingText`, or its own label when none is given), reports
 * `aria-busy="true"`, keeps its full color, shows a progress cursor and
 * ignores clicks, from the mouse and from the keyboard (Enter, Space, and the
 * implicit submit of a form). It is not `disabled`, so it keeps the focus the
 * user put on it. What it is doing is also announced to screen readers, in a
 * status region next to it.
 *
 * The width does not jump: the label and the loading content sit in the same
 * place, one over the other, and the button is as wide as the wider of the
 * two whether it is loading or not. A text that changes while loading (an
 * upload percentage) keeps its width if its digits do: pad the number to a
 * fixed count of digits with figure spaces (U+2007), as FormPanel does.
 *
 * The look lives in component-decisions.css (`data-loading`); the spinner
 * stops turning under prefers-reduced-motion.
 *
 * With `asChild` the caller's element is rendered as is and `loading` has no
 * effect: the Slot takes a single child, so there is no place for the spinner.
 * Use the plain button when the action can be in flight.
 */

import type { ComponentProps, MouseEvent, ReactElement, ReactNode } from "react";
import { Loading03Icon } from "@hugeicons/core-free-icons";
import { HugeiconsIcon } from "@hugeicons/react";

import { Button } from "@/primitives/reui/button";

export type LoadingButtonProps = ComponentProps<typeof Button> & {
  /** Shows the spinner and ignores clicks while true. Ignored with `asChild`. */
  loading?: boolean;
  /** Text next to the spinner while loading, e.g. "Saving…". Defaults to the label. */
  loadingText?: ReactNode;
};

export function LoadingButton({
  loading = false,
  loadingText,
  onClick,
  children,
  asChild = false,
  ...props
}: LoadingButtonProps): ReactElement {
  if (asChild) {
    return (
      <Button {...props} asChild onClick={onClick}>
        {children}
      </Button>
    );
  }

  const busy = loading;

  function handleClick(event: MouseEvent<HTMLButtonElement>): void {
    if (busy) {
      event.preventDefault();
      return;
    }
    onClick?.(event);
  }

  return (
    <>
      <Button
        {...props}
        onClick={handleClick}
        aria-busy={busy || undefined}
        aria-disabled={busy || props["aria-disabled"]}
        data-loading={busy ? "" : undefined}
      >
        <span data-slot="loading-button-content">
          <span data-slot="loading-button-label">{children}</span>
          <span data-slot="loading-button-progress">
            <HugeiconsIcon icon={Loading03Icon} className="icon-md" aria-hidden="true" />
            {loadingText ?? children}
          </span>
        </span>
      </Button>
      <span role="status" className="sr-only">
        {busy ? (loadingText ?? children) : null}
      </span>
    </>
  );
}
