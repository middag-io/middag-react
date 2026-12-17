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
import { getMountScope, rootsSelector } from "@/lib/scope";

const CONTAINER_ID = "middag-portals";

/** One container per plugin scope ("" when the page is not scoped). */
const cached = new Map<string, HTMLElement>();

/** Id of the container of a scope: `middag-portals-<scope>`, or the legacy id. */
function containerId(scope: string | undefined): string {
  return scope ? `${CONTAINER_ID}-${scope}` : CONTAINER_ID;
}

/** The app root of a scope (never a portal container). */
function sourceRoot(scope: string | undefined, extra = ""): Element | null {
  return document.querySelector(`${rootsSelector(scope)}${extra}:not([data-middag-portals])`);
}

/**
 * The theme to stamp on a container we create.
 *
 * getAppliedTheme() reads html.dark, which is only authoritative AFTER
 * applyTheme has run. A host that bootstraps its own theme server-side
 * declares nothing, so applyTheme has not run when the first Dialog renders
 * and asks for the container — and html.dark would say "light" for a page
 * that is dark. The root of the same scope, already stamped by the host, is
 * the better source; never the first root of another plugin.
 */
function themeForNewContainer(scope: string | undefined): string {
  const themed = sourceRoot(scope, "[data-theme]");
  return themed?.getAttribute("data-theme") ?? getAppliedTheme();
}

function create(scope: string | undefined): HTMLElement {
  const el = document.createElement("div");
  el.id = containerId(scope);
  el.classList.add("middag-root");
  el.setAttribute("data-middag-portals", "");
  if (scope) el.setAttribute("data-middag-scope", scope);
  // Stamp ONLY the node we made. Calling applyTheme here would also toggle
  // html.dark, write html.style.colorScheme and re-stamp every other
  // .middag-root — from a guessed value. A tooltip existing in the tree would
  // flip the whole app's theme, permanently.
  el.setAttribute("data-theme", themeForNewContainer(scope));
  // Carry the theme classes of the root of the SAME scope: under the
  // documented alternative placement (class="middag-root theme-ocean" on the
  // app root, docs/cli.md), a portal without them renders with the default
  // tokens — and another plugin's theme must not leak in.
  sourceRoot(scope)?.classList.forEach((c) => {
    if (c.startsWith("theme-")) el.classList.add(c);
  });
  document.body.appendChild(el);
  return el;
}

/**
 * The portal container of this plugin's scope, inside the app root's scope.
 * Never document.body.
 *
 * One container per `data-middag-scope` (`#middag-portals-<scope>`, with
 * `data-middag-portals` and `data-middag-scope`), carrying the theme of its
 * own root, never of the first root on the page. Without a scope (an
 * unscoped page) it is the single `#middag-portals`, as before.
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
 * NOTE: an overlay already mounted when the host detaches the container
 * stays in the detached node and disappears. The next render gets a fresh
 * container; the open one is not moved.
 */
export function getPortalContainer(
  requested: string | undefined = getMountScope(),
): HTMLElement | undefined {
  // Only a scope a build could produce reaches a selector or an id.
  const scope = requested && /^[a-z0-9][a-z0-9_-]*$/.test(requested) ? requested : undefined;
  if (typeof document === "undefined" || !document.body) return undefined;
  const key = scope ?? "";
  const hit = cached.get(key);
  if (hit?.isConnected) return hit;

  const existing = document.getElementById(containerId(scope));
  const el = existing instanceof HTMLElement && existing.isConnected ? existing : create(scope);
  cached.set(key, el);
  return el;
}
