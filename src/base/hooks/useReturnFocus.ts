/**
 * useReturnFocus — gives the focus back to the element that opened a dialog.
 *
 * A dialog opened by state (no DialogTrigger) has no trigger to return to, and
 * Radix sends the focus to the body when it closes: a keyboard user starts
 * again from the top of the page. Pass `open`; the hook remembers the element
 * that had the focus when the dialog opened, and the handler it returns goes
 * to DialogContent's `onCloseAutoFocus` (middag-react#206).
 *
 * When that element is gone, as the button of a row that was deleted, the focus
 * goes to the first control of the nearest thing around it that is still there.
 */

import { useCallback, useLayoutEffect, useRef } from "react";

import { focusableIn } from "@/base/utils/focusable";

export function useReturnFocus(open: boolean): (event: Event) => void {
  /** The opener, and what is around it inside the content of the page. */
  const opener = useRef<HTMLElement[]>([]);

  // Layout effect: runs before Radix moves the focus into the dialog.
  useLayoutEffect(() => {
    if (!open) return;
    const path: HTMLElement[] = [];
    let element = document.activeElement;
    while (element instanceof HTMLElement && !element.matches("body, main")) {
      path.push(element);
      element = element.parentElement;
    }
    opener.current = path;
  }, [open]);

  return useCallback((event: Event) => {
    const [first, ...around] = opener.current;
    opener.current = [];
    const target = first?.isConnected
      ? first
      : around.filter((element) => element.isConnected).flatMap(focusableIn)[0];
    if (target) {
      event.preventDefault();
      target.focus();
    }
  }, []);
}
