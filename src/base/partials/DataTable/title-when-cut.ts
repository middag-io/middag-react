import type { MouseEvent } from "react";

/**
 * Gives a cut table text its whole value as a `title`, on hover and only while
 * it is cut (middag-react#206). Table cells use `title` rather than a tooltip
 * (a decision of the design owner), so a table does not get a focus stop per
 * cell; a text that fits gets no title, so hovering a short value shows
 * nothing.
 */
export function titleWhenCut(event: MouseEvent<HTMLElement>): void {
  const element = event.currentTarget;
  if (element.scrollWidth > element.clientWidth) {
    element.title = element.textContent ?? "";
  } else {
    element.removeAttribute("title");
  }
}
