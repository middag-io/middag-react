/**
 * useFocusAfterRemoval — keeps the place of the keyboard when what has the focus
 * leaves the screen: a tag, a file, a row that was deleted. A browser gives the
 * focus to the page then, and who uses the keyboard starts again from the top.
 *
 * The focus goes to what comes next, or before when nothing comes next, inside
 * the element of the returned ref. With nothing left there, it goes to the
 * element itself. It moves only when nobody has the focus.
 */

import { useEffect, useRef, type RefObject } from "react";

import { focusableIn } from "@/base/utils/focusable";

/** The nearest place to what was removed, up to `home`. */
function nearest(removed: MutationRecord, home: Element): HTMLElement | undefined {
  let { nextSibling: after, previousSibling: before } = removed;
  let parent: Node | null = removed.target;
  while (parent && home.contains(parent)) {
    for (let node = after; node; node = node.nextSibling) {
      const [first] = focusableIn(node);
      if (first) return first;
    }
    for (let node = before; node; node = node.previousSibling) {
      const last = focusableIn(node).at(-1);
      if (last) return last;
    }
    // What took the place of the one that left is beside neither.
    const [any] = focusableIn(parent);
    if (any) return any;
    ({ nextSibling: after, previousSibling: before } = parent);
    parent = parent.parentNode;
  }
  return undefined;
}

export function useFocusAfterRemoval<T extends HTMLElement>(): RefObject<T | null> {
  const ref = useRef<T>(null);

  useEffect(() => {
    let held: { element: Element; home: Element } | null = null;

    const observer = new MutationObserver((records) => {
      if (!held || held.element.isConnected) return;
      const { element, home } = held;
      held = null;
      observer.disconnect();

      const removed = records.find(({ removedNodes }) =>
        [...removedNodes].some((node) => node.contains(element)),
      );
      const next = removed && nearest(removed, home);
      if (next) next.focus();
      else if (home.isConnected && home instanceof HTMLElement) {
        home.tabIndex = -1;
        home.addEventListener("blur", () => home.removeAttribute("tabindex"), { once: true });
        home.focus();
      }
    });

    const onFocusIn = ({ target }: FocusEvent) => {
      observer.disconnect();
      const box = ref.current;
      held =
        box && target instanceof Element && target !== box && box.contains(target)
          ? // The box itself may be drawn again as another element, as an empty list is.
            { element: target, home: box.parentElement ?? box }
          : null;
      if (held) observer.observe(document.body, { childList: true, subtree: true });
    };
    // Who leaves a place that is still there meant to leave it. A browser may
    // say the same of a place that is being removed, so look when that is done.
    const onFocusOut = ({ target }: FocusEvent) => {
      queueMicrotask(() => {
        if (held?.element === target && held.element.isConnected && document.hasFocus()) {
          held = null;
          observer.disconnect();
        }
      });
    };

    document.addEventListener("focusin", onFocusIn);
    document.addEventListener("focusout", onFocusOut);
    return () => {
      document.removeEventListener("focusin", onFocusIn);
      document.removeEventListener("focusout", onFocusOut);
      observer.disconnect();
    };
  }, []);

  return ref;
}
