/**
 * Server-declared initial appearance — SharedProps.theme.appearance sets the
 * appearance the page opens in, ahead of host detection and an older stored
 * choice. A user toggle made under the same declaration still wins and is
 * stored; a different declaration wins again.
 */

import { act, cleanup, render, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import "../setup";

import { BasicShell } from "@/base/shell/BasicShell";
import { ImmersiveShell } from "@/base/shell/ImmersiveShell";
import {
  getStoredAppearance,
  initDeclaredAppearance,
  resolveInitialAppearance,
  setAppearance,
} from "@/base/theme/appearance";
import { I18nProvider } from "@/i18n/I18nProvider";
import { Toaster } from "@/primitives/reui/sonner";

import { mockUsePage } from "../setup";

// Stub sonner's Toaster so the theme the shell hands it can be read.
vi.mock("sonner", () => ({
  Toaster: ({ theme }: { theme?: string }) => <div data-testid="toaster" data-theme={theme} />,
  toast: Object.assign(vi.fn(), { error: vi.fn(), success: vi.fn() }),
}));

function isDark(): boolean {
  return document.documentElement.classList.contains("dark");
}

function resetDom(): void {
  localStorage.clear();
  document.documentElement.classList.remove("dark");
  document.documentElement.style.colorScheme = "";
  document.body.className = "";
}

describe("resolveInitialAppearance", () => {
  beforeEach(resetDom);
  afterEach(resetDom);

  it("returns the declaration on first visit and stores it", () => {
    expect(resolveInitialAppearance("dark")).toBe("dark");
    expect(getStoredAppearance()).toBe("dark");
  });

  it("wins over an older stored choice", () => {
    setAppearance("light");
    expect(resolveInitialAppearance("dark")).toBe("dark");
  });

  it("lets a later user toggle win under the same declaration", () => {
    resolveInitialAppearance("dark");
    setAppearance("light");
    expect(getStoredAppearance()).toBe("light");
    expect(resolveInitialAppearance("dark")).toBe("light");
  });

  it("lets a new declaration win over a toggle made under the old one", () => {
    resolveInitialAppearance("dark");
    setAppearance("light");
    expect(resolveInitialAppearance("system")).toBe("system");
  });

  it("falls back to the stored choice without a known declaration", () => {
    setAppearance("dark");
    expect(resolveInitialAppearance(undefined)).toBe("dark");
    expect(resolveInitialAppearance("sepia")).toBe("dark");
  });
});

describe("initDeclaredAppearance", () => {
  beforeEach(resetDom);
  afterEach(() => {
    resetDom();
    vi.unstubAllGlobals();
  });

  it("applies a declared appearance before host detection", () => {
    // The host page says dark; the server declared light.
    document.body.classList.add("theme-dark");
    initDeclaredAppearance("light");
    expect(isDark()).toBe(false);
    initDeclaredAppearance("dark");
    expect(isDark()).toBe(true);
  });

  it("leaves the DOM alone without a declaration", () => {
    document.documentElement.classList.add("dark");
    initDeclaredAppearance(undefined);
    expect(isDark()).toBe(true);
  });
});

describe("shells read SharedProps.theme.appearance", () => {
  beforeEach(resetDom);
  afterEach(() => {
    cleanup();
    resetDom();
  });

  function renderWith(appearance: string | undefined, Shell = ImmersiveShell) {
    mockUsePage.mockReturnValue({
      props: {
        theme: { appearance, strings: {} },
        flash: {},
        locale: "en",
        scope: {},
        contract: { page: { key: "p", title: "Page", breadcrumbs: [], actions: [] } },
      },
      url: "/p",
    });
    return render(
      <I18nProvider>
        <Shell>
          <div>content</div>
        </Shell>
      </I18nProvider>,
    );
  }

  it("opens in the declared appearance", () => {
    renderWith("dark");
    expect(isDark()).toBe(true);
  });

  it("keeps a user toggle made after the declaration across renders", () => {
    renderWith("dark");
    setAppearance("light");
    cleanup();
    renderWith("dark");
    expect(isDark()).toBe(false);
    expect(getStoredAppearance()).toBe("light");
  });

  it("re-renders the toaster when the theme is applied after its first render", async () => {
    // Stored light; the declaration is applied after the toaster rendered, as
    // the shells' layout effect does. Nothing re-renders the toaster's parent.
    setAppearance("light");
    render(<Toaster />);
    expect(screen.getByTestId("toaster").getAttribute("data-theme")).toBe("light");
    act(() => {
      initDeclaredAppearance("dark");
    });
    await waitFor(() => {
      expect(screen.getByTestId("toaster").getAttribute("data-theme")).toBe("dark");
    });
  });

  it("opens BasicShell in the declared appearance too", async () => {
    setAppearance("light");
    renderWith("dark", BasicShell);
    expect(isDark()).toBe(true);
    expect(getStoredAppearance()).toBe("dark");
    await waitFor(() => {
      expect(screen.getByTestId("toaster").getAttribute("data-theme")).toBe("dark");
    });
  });
});
