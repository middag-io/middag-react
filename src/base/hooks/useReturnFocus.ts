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
 * goes to what is beside it, after or before, as the row that comes next, and
 * otherwise to the first control of the nearest thing around it.
 */

import { useCallback, useLayoutEffect, useRef } from "react";

import { focusableIn } from "@/base/utils/focusable";

interface Place {
  element: HTMLElement;
  after: Element[];
  before: Element[];
}

/** The nearest control beside what left the page. */
function besideGone(path: Place[]): HTMLElement | undefined {
  for (const { element, after, before } of path) {
    if (element.isConnected) return undefined;
    for (const node of after) {
      const [first] = focusableIn(node);
      if (first) return first;
    }
    for (const node of before) {
      const last = focusableIn(node).at(-1);
      if (last) return last;
    }
  }
  return undefined;
}

export function useReturnFocus(open: boolean): (event: Event) => void {
  /** The opener and what is around it inside the content of the page, with what is beside each. */
  const opener = useRef<Place[]>([]);

  // Layout effect: runs before Radix moves the focus into the dialog.
  useLayoutEffect(() => {
    if (!open) return;
    const path: Place[] = [];
    let element = document.activeElement;
    while (element instanceof HTMLElement && !element.matches("body, main")) {
      const beside = [...(element.parentElement?.children ?? [])];
      const at = beside.indexOf(element);
      path.push({ element, after: beside.slice(at + 1), before: beside.slice(0, at).reverse() });
      element = element.parentElement;
    }
    opener.current = path;
  }, [open]);

  return useCallback((event: Event) => {
    const [first, ...around] = opener.current;
    opener.current = [];
    if (!first) return;
    const target = first.element.isConnected
      ? first.element
      : (besideGone([first, ...around]) ??
        around
          .filter(({ element }) => element.isConnected)
          .flatMap((at) => focusableIn(at.element))[0]);
    if (target) {
      event.preventDefault();
      target.focus();
    }
  }, []);
}
