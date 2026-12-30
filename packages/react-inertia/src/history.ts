/**
 * The back and forward buttons, before Inertia sees them.
 *
 * Inertia opens the other page at once and tells nobody before, so what the
 * person typed is gone. Here the question comes first; when the answer is no,
 * the address goes back to the page that stayed on the screen.
 *
 * With the Navigation API the browser says which entry it left, so it returns
 * there and nothing is lost. An older browser that does not have
 * it cannot say whether the button was back or forward, so the page that stayed
 * becomes a new entry: the back button works as before, and the entries
 * ahead, that the forward button would open, are gone.
 */
import { router } from "@inertiajs/core";

interface NavigationLike {
  currentEntry: { index: number } | null;
}

const currentIndex = (): number | null =>
  (window as { navigation?: NavigationLike }).navigation?.currentEntry?.index ?? null;

/** The address without the anchor: to move inside a page is not to leave it. */
const pageAddress = (): string => window.location.pathname + window.location.search;

let stop: (() => void) | null = null;

/**
 * @param mayLeave called with the address the button asks for, and with what
 *   goes there again after the page stayed
 *
 * @returns the function that stops watching
 */
export function watchHistory(mayLeave: (url: string, again: () => void) => boolean): () => void {
  stop?.();

  let index = currentIndex();
  let address = pageAddress();
  let returning = false;

  const settle = () => {
    index = currentIndex();
    address = pageAddress();
  };

  const onPopState = (event: PopStateEvent) => {
    if (returning) {
      // The way back to the page that stayed: Inertia never left it.
      returning = false;
      event.stopImmediatePropagation();
      settle();
      return;
    }

    const to = currentIndex();
    const steps = index !== null && to !== null ? to - index : 0;
    // With no steps the page that stayed is a new entry on top of the one asked for.
    const again = () => window.history.go(steps || -1);
    if (pageAddress() === address || mayLeave(window.location.href, again)) {
      settle();
      return;
    }

    event.stopImmediatePropagation();

    if (steps !== 0) {
      returning = true;
      window.history.go(-steps);
      return;
    }

    // Inertia still has the page that stayed, with what it remembers of it.
    router.push({ preserveScroll: true, preserveState: true });
  };

  // In the capture phase, so it runs before the listener of Inertia.
  window.addEventListener("popstate", onPopState, true);
  const offNavigate = router.on("navigate", settle);

  stop = () => {
    window.removeEventListener("popstate", onPopState, true);
    offNavigate();
    stop = null;
  };
  return stop;
}
