/** What the keyboard can reach inside an element, in the order of the page. */
export function focusableIn(root: Node | null): HTMLElement[] {
  if (!(root instanceof HTMLElement)) return [];
  return [root, ...root.querySelectorAll<HTMLElement>("*")].filter(
    (element) =>
      element.isConnected &&
      element.matches("a[href], button, input, select, textarea, [tabindex]") &&
      !element.matches(":disabled, [tabindex='-1'], [type=hidden]") &&
      !element.closest("[inert]") &&
      (element.checkVisibility?.({ visibilityProperty: true }) ?? true),
  );
}
