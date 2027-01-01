import { readdirSync, readFileSync } from "node:fs";
import path from "node:path";
import { act, cleanup, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import {
  getThemeOverrides,
  getThemes,
  MIDDAGThemeProvider,
  registerTheme,
  THEME_IDS,
  useThemeOverrides,
  useThemes,
} from "@/base/theme/theme-context";
import { SidebarProvider } from "@/primitives/reui/sidebar";

import { OPPOSITE } from "./opposite-theme";

function Shown() {
  return <output>{JSON.stringify(useThemeOverrides())}</output>;
}
const shown = () => JSON.parse(screen.getByRole("status").textContent ?? "null");

let count = 0;
/** A name that no other test registered: the registry lives as long as the file. */
const fresh = () => `ocean-${(count += 1)}`;

beforeEach(() => void vi.spyOn(console, "warn").mockImplementation(() => {}));
afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
});

describe("the themes of the package", () => {
  it("are classic and middag, with the same variations, and have their CSS", () => {
    expect(THEME_IDS).toEqual(["classic", "middag"]);
    const { id, className, ...classic } = getThemeOverrides("classic");
    expect([id, className]).toEqual(["classic", "theme-classic"]);
    expect(getThemeOverrides("middag")).toEqual({
      id: "middag",
      className: "theme-middag",
      ...classic,
    });
    const files = readdirSync(path.resolve(__dirname, "../../src/base/theme/themes"));
    expect(files.sort()).toEqual(THEME_IDS.map((name) => `${name}.css`));
  });

  it("cannot be replaced", () => {
    for (const id of THEME_IDS) expect(() => registerTheme({ id })).toThrow(/of this package/);
    expect(getThemeOverrides("classic").card.bordered).toBe(true);
  });
});

describe("registerTheme", () => {
  it("fills what is left out with classic", () => {
    const id = fresh();
    registerTheme({ id, table: { density: "compact" } });
    const classic = getThemeOverrides("classic");
    expect(getThemeOverrides(id)).toEqual({
      ...classic,
      id,
      className: `theme-${id}`,
      table: { ...classic.table, density: "compact" },
    });
  });

  it("keeps the name, the class, the variations and the widths of the sidebar", () => {
    registerTheme(OPPOSITE);
    expect(getThemes().find(({ id }) => id === "opposite")).toEqual(OPPOSITE);
  });

  it("refuses a name that cannot be a class", () => {
    for (const id of ["", "Ocean", "my theme", "1st", "a.b"])
      expect(() => registerTheme({ id })).toThrow(/not a theme name/);
  });

  it("refuses a class that the CSS of the package does not find", () => {
    for (const className of ["", "ocean", "theme-", "theme-a theme-b"])
      expect(() => registerTheme({ id: fresh(), className })).toThrow(/is not a class/);
    const id = fresh();
    registerTheme({ id, className: "my-theme-ocean" });
    expect(getThemeOverrides(id).className).toBe("my-theme-ocean");
  });

  it("takes undefined as left out", () => {
    const id = fresh();
    registerTheme({ id, badge: { variant: undefined, rounded: false }, card: undefined });
    const { badge, card } = getThemeOverrides("classic");
    expect(getThemeOverrides(id)).toMatchObject({ badge: { ...badge, rounded: false }, card });
  });

  it("hands out themes that cannot be written on", () => {
    const id = fresh();
    const given = { id, sidebar: { width: "200px" } };
    registerTheme(given);
    given.sidebar.width = "1px";
    expect(getThemeOverrides(id).sidebar.width).toBe("200px");
    expect(() => (getThemes() as unknown[]).push({ id: "intruder" })).toThrow(TypeError);
    for (const theme of getThemes()) {
      expect(() => (theme.sidebar.width = "1px")).toThrow(TypeError);
      expect(() => (theme.className = "x")).toThrow(TypeError);
    }
  });

  it("replaces a theme registered with the same name, without a second entry", () => {
    const id = fresh();
    registerTheme({ id, button: { size: "sm" } });
    registerTheme({ id, card: { bordered: false } });
    expect(getThemes().filter((theme) => theme.id === id)).toHaveLength(1);
    expect(getThemeOverrides(id)).toMatchObject({
      button: { size: "auto" },
      card: { bordered: false },
    });
  });
});

describe("MIDDAGThemeProvider", () => {
  it("gives classic with no provider", () => {
    render(<Shown />);
    expect(shown()).toEqual(getThemeOverrides("classic"));
  });

  it("gives a theme registered before the screen is drawn, or after it", () => {
    const [before, after] = [fresh(), fresh()];
    registerTheme({ id: before, button: { size: "sm" } });
    const { rerender } = render(
      <MIDDAGThemeProvider theme={before}>
        <Shown />
      </MIDDAGThemeProvider>,
    );
    expect(shown()).toMatchObject({ id: before, button: { size: "sm" } });

    rerender(
      <MIDDAGThemeProvider theme={after}>
        <Shown />
      </MIDDAGThemeProvider>,
    );
    expect(shown().id).toBe("classic");
    act(() => registerTheme({ id: after, button: { size: "sm" } }));
    expect(shown()).toMatchObject({ id: after, button: { size: "sm" } });
  });

  it("looks like classic with a name that nobody registered, and says so", () => {
    render(
      <MIDDAGThemeProvider theme="nobody">
        <Shown />
      </MIDDAGThemeProvider>,
    );
    expect(shown().id).toBe("classic");
    expect(vi.mocked(console.warn).mock.calls.flat().join()).toContain(
      '"nobody" is not registered',
    );
  });

  it("lists a theme registered later in a menu of themes", () => {
    const id = fresh();
    function Menu() {
      return (
        <ul>
          {useThemes().map((theme) => (
            <li key={theme.id}>{theme.id}</li>
          ))}
        </ul>
      );
    }
    render(<Menu />);
    expect(screen.queryByText(id)).toBeNull();
    act(() => registerTheme({ id }));
    expect(screen.getByText(id)).toBeTruthy();
  });

  it("reaches a component that came with the other copy of the package", async () => {
    vi.resetModules();
    const other = await import("@/base/theme/theme-context");
    expect(other.registerTheme).not.toBe(registerTheme);
    const id = fresh();
    other.registerTheme({ id, button: { size: "sm" } });
    render(
      <other.MIDDAGThemeProvider theme={id}>
        <Shown />
      </other.MIDDAGThemeProvider>,
    );
    expect(shown()).toMatchObject({ id, button: { size: "sm" } });
  });
});

describe("the sidebar", () => {
  // jsdom has no media queries, and the sidebar asks for the width of the screen.
  beforeEach(
    () =>
      void vi.stubGlobal("matchMedia", () => ({
        matches: false,
        addEventListener() {},
        removeEventListener() {},
      })),
  );
  afterEach(() => void vi.unstubAllGlobals());

  const width = () => {
    const style = document.querySelector<HTMLElement>('[data-slot="sidebar-wrapper"]')!.style;
    return [
      style.getPropertyValue("--sidebar-width"),
      style.getPropertyValue("--sidebar-width-icon"),
    ];
  };

  it("has the widths of the theme, and the ones of today with no theme or with classic", () => {
    registerTheme(OPPOSITE);
    render(<SidebarProvider>x</SidebarProvider>);
    expect(width()).toEqual(["16rem", "3rem"]);
    cleanup();
    for (const [theme, widths] of [
      ["classic", ["16rem", "3rem"]],
      ["opposite", ["200px", "40px"]],
    ] as const) {
      render(
        <MIDDAGThemeProvider theme={theme}>
          <SidebarProvider>x</SidebarProvider>
        </MIDDAGThemeProvider>,
      );
      expect(width()).toEqual(widths);
      cleanup();
    }
  });

  it("gives way to the widths that the page asks for", () => {
    registerTheme(OPPOSITE);
    render(
      <MIDDAGThemeProvider theme="opposite">
        <SidebarProvider style={{ "--sidebar-width": "300px" } as React.CSSProperties}>
          x
        </SidebarProvider>
      </MIDDAGThemeProvider>,
    );
    expect(width()).toEqual(["300px", "40px"]);
  });
});

describe("every variation", () => {
  /** Declared, and no component reads it yet. Take a line away with the component that reads it. */
  const NOT_READ_YET = [
    "badge.variant",
    "badge.rounded",
    "button.size",
    "tabs.variant",
    "table.density",
    "table.stripedRows",
    "card.bordered",
  ];
  const variations = Object.entries(getThemeOverrides("classic")).flatMap(([group, values]) =>
    typeof values === "string" ? [] : Object.keys(values).map((key) => [group, key] as const),
  );

  it("is different in the theme of the tests", () => {
    registerTheme(OPPOSITE);
    const value = (theme: string, group: string, key: string) =>
      (getThemeOverrides(theme) as unknown as Record<string, Record<string, unknown>>)[group][key];
    for (const [group, key] of variations)
      expect(value("opposite", group, key), `${group}.${key}`).not.toBe(
        value("classic", group, key),
      );
  });

  it("is read by a component, as <group>.<key>", () => {
    const src = path.resolve(__dirname, "../../src");
    const readers = readdirSync(src, { recursive: true, encoding: "utf8" })
      .filter((file) => /\.tsx?$/.test(file) && !/theme-(registry|context)\./.test(file))
      .map((file) => readFileSync(path.join(src, file), "utf8"))
      .filter((code) => code.includes("useThemeOverrides("));
    const unread = variations
      .map(([group, key]) => `${group}.${key}`)
      .filter((name) => !readers.some((code) => new RegExp(`\\b${name}\\b`).test(code)));
    expect(unread).toEqual(NOT_READ_YET);
  });
});
