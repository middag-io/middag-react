/**
 * What a link of the page may open: the site itself, `https:`, and what the
 * page declares in `PageContract.allowedLinks`. Every address that the server
 * sends goes through here before it opens, also inside formatted text.
 */

import { browserUrlTarget } from "@/base/utils/url-target";
import type { AllowedLinks } from "@/contracts/generated";
import { router, type VisitOptions } from "@/lib/transport";

/** `here` opens inside the app, and `elsewhere` is for the browser. */
export type LinkPlace = "here" | "elsewhere";

/** The only schemes besides http and https that a page may declare. */
const DECLARABLE = ["mailto", "tel"];

/** Where an address opens, or null when it does not: it is drawn as text then. */
export function placeOf(
  href: string | null | undefined,
  allowed: AllowedLinks | undefined,
): LinkPlace | null {
  const address = browserUrlTarget(href ?? "");
  // Two slashes of any kind go to another site with no scheme written.
  if (address === "" || /^[/\\]{2}/.test(address)) return null;

  const inBrowser = typeof document !== "undefined";
  let url: URL;
  try {
    url = new URL(address, inBrowser ? document.baseURI : "https://site.invalid");
  } catch {
    return null;
  }

  const scheme = url.protocol.slice(0, -1);
  if (scheme === "http" || scheme === "https") {
    const site = inBrowser ? window.location.origin : "https://site.invalid";
    if (url.origin === site) return "here";
    return scheme === "https" || allowed?.origins?.includes(url.origin) ? "elsewhere" : null;
  }
  const declared = allowed?.schemes?.some((one) => one === scheme);
  return declared && DECLARABLE.includes(scheme) ? "elsewhere" : null;
}

export interface OpenLinkOptions extends VisitOptions {
  /** Open in another tab. */
  newTab?: boolean;
}

/** Opens an address as a click on its link does. False when the page does not allow it. */
export function openLink(
  href: string | null | undefined,
  allowed: AllowedLinks | undefined,
  { newTab, ...visit }: OpenLinkOptions = {},
): boolean {
  const place = placeOf(href, allowed);
  if (!href || !place) return false;

  if (newTab) {
    window.open(href, "_blank", "noopener");
  } else if (place === "here") {
    if (Object.keys(visit).length > 0) router.visit(href, visit);
    else router.visit(href);
  } else {
    const link = document.createElement("a");
    link.href = href;
    link.click();
  }
  return true;
}
