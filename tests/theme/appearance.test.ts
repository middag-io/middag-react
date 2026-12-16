import { afterEach, describe, expect, it, vi } from "vitest";

import { applyTheme, getEffectiveTheme, type Appearance } from "@/base/theme/appearance";

describe("applyTheme — color-scheme sync", () => {
  afterEach(() => {
    document.documentElement.classList.remove("dark");
    document.documentElement.style.colorScheme = "";
  });

  it("sets color-scheme=dark and .dark class when applying dark", () => {
    applyTheme("dark");
    expect(document.documentElement.style.colorScheme).toBe("dark");
    expect(document.documentElement.classList.contains("dark")).toBe(true);
  });

  it("sets color-scheme=light and removes .dark class when applying light", () => {
    applyTheme("dark");
    applyTheme("light");
    expect(document.documentElement.style.colorScheme).toBe("light");
    expect(document.documentElement.classList.contains("dark")).toBe(false);
  });

  it("mirrors data-theme onto .middag-root elements", () => {
    const root = document.createElement("div");
    root.className = "middag-root";
    document.body.appendChild(root);
    applyTheme("dark");
    expect(root.getAttribute("data-theme")).toBe("dark");
    document.body.removeChild(root);
  });
});

describe("getEffectiveTheme", () => {
  it("passes light and dark through", () => {
    expect(getEffectiveTheme("light")).toBe("light");
    expect(getEffectiveTheme("dark")).toBe("dark");
  });

  it.each([
    [true, "dark"],
    [false, "light"],
  ])("follows prefers-color-scheme (dark: %s) when the host gives no signal", (dark, theme) => {
    vi.stubGlobal("matchMedia", (query: string) => ({
      matches: query === "(prefers-color-scheme: dark)" ? dark : !dark,
    }));
    const result = getEffectiveTheme("system");
    vi.unstubAllGlobals();
    expect(result).toBe(theme);
  });

  it.each([
    [true, "dark"],
    [false, "light"],
  ])(
    "treats data-theme=auto on the host as an opt-in to prefers-color-scheme (dark: %s)",
    (dark, theme) => {
      document.documentElement.setAttribute("data-theme", "auto");
      vi.stubGlobal("matchMedia", (query: string) => ({
        matches: query === "(prefers-color-scheme: dark)" ? dark : !dark,
      }));
      const result = getEffectiveTheme("system");
      vi.unstubAllGlobals();
      document.documentElement.removeAttribute("data-theme");
      expect(result).toBe(theme);
    },
  );

  it("resolves an unknown preference like system, never returning it", () => {
    vi.stubGlobal("matchMedia", () => ({ matches: false }));
    const result = getEffectiveTheme("sepia" as Appearance);
    vi.unstubAllGlobals();
    expect(["light", "dark"]).toContain(result);
  });
});

describe("applyTheme and a container created after boot", () => {
  it("restamps a portal container that did not exist at boot", async () => {
    document.body.innerHTML = "";
    document.documentElement.classList.remove("dark");
    vi.resetModules();
    const { getPortalContainer } = await import("@/lib/portal-container");

    applyTheme("light");
    const container = getPortalContainer()!;
    expect(container.getAttribute("data-theme")).toBe("light");

    applyTheme("dark");
    expect(container.getAttribute("data-theme")).toBe("dark");
  });
});
