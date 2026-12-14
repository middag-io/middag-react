/**
 * Portal container for CSS isolation — owned by the library.
 *
 * Radix, Base UI, dnd-kit and Lexical all default their portals to
 * document.body, which is outside .middag-root: scoped utilities do not reach
 * them and the surface renders with no background, no width and no stacking.
 *
 * This module returns the one node every portal must mount into. It CREATES
 * that node when the host page has not: depending on the host to build the
 * library's own boundary is what left portals outside it, silently, whenever
 * the host forgot. There is deliberately no document.body fallback — falling
 * back to body is the bug, not the safety net.
 */
import { getAppliedTheme } from "@/base/theme/appearance";

const CONTAINER_ID = "middag-portals";

let cached: HTMLElement | null = null;

/**
 * The theme to stamp on a container we create.
 *
 * getAppliedTheme() reads html.dark, which is only authoritative AFTER
 * applyTheme has run. A host that bootstraps its own theme server-side
 * declares nothing, so applyTheme has not run when the first Dialog renders
 * and asks for the container — and html.dark would say "light" for a page
 * that is dark. An existing root the host already stamped is the better
 * source, so prefer it.
 */
function themeForNewContainer(): string {
  const themed = document.querySelector(".middag-root[data-theme]");
  return themed?.getAttribute("data-theme") ?? getAppliedTheme();
}

function create(): HTMLElement {
  const el = document.createElement("div");
  el.id = CONTAINER_ID;
  el.classList.add("middag-root");
  // Stamp ONLY the node we made. Calling applyTheme here would also toggle
  // html.dark, write html.style.colorScheme and re-stamp every other
  // .middag-root — from a guessed value. A tooltip existing in the tree would
  // flip the whole app's theme, permanently.
  el.setAttribute("data-theme", themeForNewContainer());
  // Carry the host's theme classes too: under the documented alternative
  // placement (class="middag-root theme-ocean" on the app root, docs/cli.md),
  // a portal without them renders with the default tokens.
  const source = document.querySelector(".middag-root");
  source?.classList.forEach((c) => {
    if (c.startsWith("theme-")) el.classList.add(c);
  });
  document.body.appendChild(el);
  return el;
}

/**
 * The portal container, inside the app root. Never document.body.
 *
 * The cache is revalidated against the live document: a host that re-renders
 * its page can detach the node, and a detached container renders nothing.
 *
 * Returns undefined when there is no document to build it in (server render,
 * or a bundle evaluated from <head> before <body> exists). Undefined is the
 * right answer, not a thrown error: the wrappers pass it straight to the
 * vendor's `container`, and every vendor treats a missing container as "not
 * yet" and renders nothing on the server — which is what keeps the server
 * markup and the first client render in step.
 *
 * NOTE: an overlay already mounted when the host detaches #middag-portals
 * stays in the detached node and disappears. The next render gets a fresh
 * container; the open one is not moved.
 */
export function getPortalContainer(): HTMLElement | undefined {
  if (typeof document === "undefined" || !document.body) return undefined;
  if (cached?.isConnected) return cached;

  const existing = document.getElementById(CONTAINER_ID);
  cached = existing instanceof HTMLElement && existing.isConnected ? existing : create();
  return cached;
}
