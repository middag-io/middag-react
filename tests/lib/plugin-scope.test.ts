/**
 * Per plugin scope at runtime (middag-react#252): one portal container per
 * `data-middag-scope`, carrying the theme of its own root; the appearance
 * switch stamps only the roots of its own scope.
 */
import { beforeEach, describe, expect, it, vi } from "vitest";

function root(scope: string, theme: string, dataTheme?: string): HTMLElement {
  const el = document.createElement("div");
  el.className = `middag-root ${theme}`;
  el.setAttribute("data-middag-scope", scope);
  if (dataTheme) el.setAttribute("data-theme", dataTheme);
  document.body.appendChild(el);
  return el;
}

async function load() {
  const scope = await import("@/lib/scope");
  const portals = await import("@/lib/portal-container");
  const appearance = await import("@/base/theme/appearance");
  return { ...scope, ...portals, ...appearance };
}

describe("plugin scope", () => {
  beforeEach(() => {
    document.body.innerHTML = "";
    document.documentElement.classList.remove("dark");
    vi.resetModules();
  });

  it("gives each scope its own container, with the theme of its own root", async () => {
    root("local_a", "theme-classic", "light");
    root("local_b", "theme-middag", "dark");
    const { getPortalContainer } = await load();

    const a = getPortalContainer("local_a")!;
    const b = getPortalContainer("local_b")!;
    expect(a).not.toBe(b);
    expect(a.id).toBe("middag-portals-local_a");
    expect(a.getAttribute("data-middag-scope")).toBe("local_a");
    expect(a.hasAttribute("data-middag-portals")).toBe(true);
    expect(a.classList.contains("theme-classic")).toBe(true);
    expect(a.getAttribute("data-theme")).toBe("light");
    expect(b.id).toBe("middag-portals-local_b");
    expect(b.classList.contains("theme-middag")).toBe(true);
    expect(b.classList.contains("theme-classic")).toBe(false);
    expect(b.getAttribute("data-theme")).toBe("dark");
    // Cached per scope.
    expect(getPortalContainer("local_a")).toBe(a);
  });

  it("uses the registered mount element's scope by default", async () => {
    root("local_a", "theme-classic");
    const mountB = root("local_b", "theme-middag");
    const { getPortalContainer, registerMountElement } = await load();
    registerMountElement(mountB);
    expect(getPortalContainer()!.id).toBe("middag-portals-local_b");
  });

  it("falls back to the only scoped root, and to the first one with a warning", async () => {
    root("local_a", "theme-classic");
    const { getMountScope } = await load();
    expect(getMountScope()).toBe("local_a");

    root("local_b", "theme-middag");
    const warn = vi.spyOn(console, "warn").mockImplementation(() => {});
    expect(getMountScope()).toBe("local_a");
    expect(warn).toHaveBeenCalledWith(expect.stringMatching(/registerMountElement/));
    warn.mockRestore();
  });

  it("stamps data-theme only on the roots and containers of its own scope", async () => {
    const a = root("local_a", "theme-classic", "light");
    const b = root("local_b", "theme-middag", "light");
    const { applyTheme, registerMountElement, getPortalContainer } = await load();
    registerMountElement(a);
    const portalA = getPortalContainer()!;
    applyTheme("dark");
    expect(a.getAttribute("data-theme")).toBe("dark");
    expect(portalA.getAttribute("data-theme")).toBe("dark");
    expect(b.getAttribute("data-theme")).toBe("light");
  });

  it("keeps the single #middag-portals on an unscoped page", async () => {
    const { getPortalContainer } = await load();
    expect(getPortalContainer()!.id).toBe("middag-portals");
  });

  it("ignores a scope a build could not produce, instead of breaking the selector", async () => {
    const warn = vi.spyOn(console, "warn").mockImplementation(() => {});
    root('bad"]scope', "theme-classic");
    const { getMountScope, rootsSelector, getPortalContainer } = await load();
    expect(getMountScope()).toBeUndefined();
    expect(rootsSelector('x"] , body')).toBe(".middag-root");
    expect(() => document.querySelectorAll(rootsSelector('x"] , body'))).not.toThrow();
    expect(getPortalContainer('bad"]scope')!.id).toBe("middag-portals");
    expect(warn).toHaveBeenCalledWith(expect.stringMatching(/ignoring data-middag-scope/));
    warn.mockRestore();
  });
});
