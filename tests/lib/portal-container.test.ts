/**
 * The library owns the portal boundary.
 *
 * getPortalContainer() used to read #middag-portals and fall back to
 * document.body when the host had not created it — silently placing every
 * portal outside .middag-root. These tests pin the inverted contract: the
 * library creates and revalidates the node itself.
 */
import { beforeEach, describe, expect, it, vi } from "vitest";

import { applyTheme } from "@/base/theme/appearance";

/** Fresh module per test: the container is cached in module scope. */
async function freshGetPortalContainer(): Promise<() => HTMLElement | undefined> {
  const mod = await import("@/lib/portal-container");
  return mod.getPortalContainer;
}

describe("getPortalContainer", () => {
  beforeEach(() => {
    document.body.innerHTML = "";
    document.documentElement.classList.remove("dark");
    vi.resetModules();
  });

  it("creates #middag-portals when the host did not", async () => {
    const getPortalContainer = await freshGetPortalContainer();
    const el = getPortalContainer()!;
    expect(el.id).toBe("middag-portals");
    expect(el.classList.contains("middag-root")).toBe(true);
    expect(el.parentElement).toBe(document.body);
  });

  it("reuses the node the host already created", async () => {
    const host = document.createElement("div");
    host.id = "middag-portals";
    host.classList.add("middag-root");
    document.body.appendChild(host);
    const getPortalContainer = await freshGetPortalContainer();
    expect(getPortalContainer()).toBe(host);
  });

  it("recreates the container after it is detached", async () => {
    const getPortalContainer = await freshGetPortalContainer();
    const first = getPortalContainer()!;
    first.remove();
    const second = getPortalContainer()!;
    expect(second).not.toBe(first);
    expect(second.isConnected).toBe(true);
  });

  it("carries the current data-theme onto a container it creates", async () => {
    applyTheme("dark");
    const getPortalContainer = await freshGetPortalContainer();
    expect(getPortalContainer()!.getAttribute("data-theme")).toBe("dark");
  });

  it("never returns document.body", async () => {
    const getPortalContainer = await freshGetPortalContainer();
    expect(getPortalContainer()).not.toBe(document.body);
  });
});

describe("getPortalContainer side effects", () => {
  beforeEach(async () => {
    document.body.innerHTML = "";
    document.documentElement.classList.remove("dark");
    document.documentElement.style.colorScheme = "";
    vi.resetModules();
  });

  it("does not restamp roots the host already themed", async () => {
    // A host that bootstraps its own theme server-side declares nothing, so
    // applyTheme has not run when the first Dialog renders and asks for the
    // container. Guessing the theme from html.dark would rewrite this root.
    const hostRoot = document.createElement("div");
    hostRoot.classList.add("middag-root");
    hostRoot.setAttribute("data-theme", "dark");
    document.body.appendChild(hostRoot);

    const getPortalContainer = await freshGetPortalContainer();
    getPortalContainer();

    expect(hostRoot.getAttribute("data-theme")).toBe("dark");
  });

  it("does not touch the document element", async () => {
    const getPortalContainer = await freshGetPortalContainer();
    getPortalContainer();

    expect(document.documentElement.style.colorScheme).toBe("");
    expect(document.documentElement.classList.contains("dark")).toBe(false);
  });
});
