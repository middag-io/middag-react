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
import { applyTheme, getAppliedTheme } from "@/base/theme/appearance";

const CONTAINER_ID = "middag-portals";

let cached: HTMLElement | null = null;

function create(): HTMLElement {
  const el = document.createElement("div");
  el.id = CONTAINER_ID;
  el.classList.add("middag-root");
  document.body.appendChild(el);
  // applyTheme stamps data-theme on every .middag-root present when it runs.
  // A container created after boot missed that pass, so carry the value now.
  applyTheme(getAppliedTheme());
  return el;
}

/**
 * The portal container, inside the app root. Never document.body.
 *
 * The cache is revalidated against the live document: a host that re-renders
 * its page can detach the node, and a detached container renders nothing.
 */
export function getPortalContainer(): HTMLElement {
  if (cached?.isConnected) return cached;

  const existing = document.getElementById(CONTAINER_ID);
  cached = existing instanceof HTMLElement && existing.isConnected ? existing : create();
  return cached;
}
