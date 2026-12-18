/**
 * useReturnFocus — gives the focus back to the element that opened a dialog.
 *
 * A dialog opened by state (no DialogTrigger) has no trigger to return to, and
 * Radix sends the focus to the body when it closes: a keyboard user starts
 * again from the top of the page. Pass `open`; the hook remembers the element
 * that had the focus when the dialog opened, and the handler it returns goes
 * to DialogContent's `onCloseAutoFocus` (middag-react#206).
 */

import { useCallback, useLayoutEffect, useRef } from "react";

export function useReturnFocus(open: boolean): (event: Event) => void {
  const opener = useRef<HTMLElement | null>(null);

  // Layout effect: runs before Radix moves the focus into the dialog.
  useLayoutEffect(() => {
    if (open && document.activeElement instanceof HTMLElement) {
      opener.current = document.activeElement;
    }
  }, [open]);

  return useCallback((event: Event) => {
    const element = opener.current;
    if (element?.isConnected) {
      event.preventDefault();
      element.focus();
    }
    opener.current = null;
  }, []);
}
