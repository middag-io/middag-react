import { readdirSync, readFileSync } from "node:fs";
import path from "node:path";
import type { ReactElement } from "react";
import { cleanup, render } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";

import "../setup";

import { TabsBlock } from "@/base/blocks/TabsBlock";
import { SlidingTabsList } from "@/base/partials/SlidingTabsList";
import { MIDDAGThemeProvider, registerTheme } from "@/base/theme/theme-context";
import { I18nProvider } from "@/i18n/I18nProvider";
import { cn } from "@/lib/utils";
import { Badge, badgeVariants } from "@/primitives/reui/badge";
import { Button, buttonVariants } from "@/primitives/reui/button";
import { Card } from "@/primitives/reui/card";
import { DateSelector } from "@/primitives/reui/date-selector";
import { Tabs, TabsList, TabsTrigger } from "@/primitives/reui/tabs";

import { block, tabsData } from "../helpers";
import { OPPOSITE } from "./opposite-theme";

registerTheme(OPPOSITE);
registerTheme({ id: "soft-badges", badge: { variant: "soft" }, button: { size: "default" } });

/** The classes of the element, in a theme or with no provider. */
function classes(element: ReactElement, theme?: string): string {
  const { container } = render(
    theme ? <MIDDAGThemeProvider theme={theme}>{element}</MIDDAGThemeProvider> : element,
  );
  const found = container.firstElementChild!.className;
  cleanup();
  return found;
}

afterEach(() => cleanup());

describe("Button", () => {
  const size = (name: Parameters<typeof buttonVariants>[0]) => cn(buttonVariants(name));

  it("has the size of its place with no theme, and with the two of this package", () => {
    for (const theme of [undefined, "classic", "middag"]) {
      expect(classes(<Button>x</Button>, theme)).toBe(size({ size: "default" }));
      expect(classes(<Button defaultSize="sm">x</Button>, theme)).toBe(size({ size: "sm" }));
    }
  });

  it("takes the size of the theme", () => {
    expect(classes(<Button>x</Button>, "opposite")).toBe(size({ size: "sm" }));
    const small = <Button defaultSize="sm">x</Button>;
    expect(classes(small, "soft-badges")).toBe(size({ size: "default" }));
  });

  it("keeps the size that the page asks for", () => {
    for (const asked of ["default", "xs", "lg", "icon", "icon-xs"] as const)
      expect(classes(<Button size={asked}>x</Button>, "opposite")).toBe(size({ size: asked }));
    expect(classes(<Button size="sm">x</Button>, "soft-badges")).toBe(size({ size: "sm" }));
  });

  it("asks for no small size in the library, so the theme holds there", () => {
    const base = path.resolve(__dirname, "../../src/base");
    const fixed = readdirSync(base, { recursive: true, encoding: "utf8" })
      .filter((file) => file.endsWith(".tsx"))
      .filter((file) =>
        /<(Loading)?Button\b(?:(?!<\/?[A-Z])[\s\S])*?\ssize="(sm|default)"/.test(
          readFileSync(path.join(base, file), "utf8"),
        ),
      );
    expect(fixed, 'use defaultSize="sm"').toEqual([]);
  });
});

describe("Badge", () => {
  const look = (variant: Parameters<typeof badgeVariants>[0]) => cn(badgeVariants(variant));
  const STYLES = [
    ["default", "primary-outline", "primary-light"],
    ["secondary", "outline", "invert-light"],
    ["outline", "outline", "invert-light"],
    ["success", "success-outline", "success-light"],
    ["warning", "warning-outline", "warning-light"],
    ["destructive", "destructive-outline", "destructive-light"],
    ["info", "info-outline", "info-light"],
    ["invert", "outline", "invert-light"],
    ["warning-light", "warning-outline", "warning-light"],
  ] as const;

  it("has the variant of its place with no theme, and with the two of this package", () => {
    for (const theme of [undefined, "classic", "middag"])
      for (const [variant] of STYLES)
        expect(classes(<Badge defaultVariant={variant}>x</Badge>, theme)).toBe(look({ variant }));
  });

  it("keeps its tone and takes the style and the corner of the theme", () => {
    for (const [variant, outline, soft] of STYLES) {
      const badge = <Badge defaultVariant={variant}>x</Badge>;
      expect(classes(badge, "opposite")).toBe(look({ variant: outline, radius: "small" }));
      expect(classes(badge, "soft-badges")).toBe(look({ variant: soft }));
    }
  });

  it("keeps what the page asks for", () => {
    const badge = (
      <Badge variant="success" radius="full">
        x
      </Badge>
    );
    expect(classes(badge, "opposite")).toBe(look({ variant: "success", radius: "full" }));
  });
});

describe("the tabs", () => {
  for (const variant of ["default", "line", "pill"] as const)
    registerTheme({ id: `tabs-${variant}`, tabs: { variant } });

  function variantOf(element: ReactElement, theme?: string): string | null {
    const { container } = render(
      theme ? <MIDDAGThemeProvider theme={theme}>{element}</MIDDAGThemeProvider> : element,
    );
    const found = container.querySelector('[data-slot="tabs-list"]')!.getAttribute("data-variant");
    cleanup();
    return found;
  }
  const blockOfTabs = (
    <I18nProvider>
      <TabsBlock block={block("tabs", "tabs", tabsData())} />
    </I18nProvider>
  );
  const list = (props: object, List: typeof TabsList | typeof SlidingTabsList = TabsList) => (
    <Tabs defaultValue="a">
      <List {...props}>
        <TabsTrigger value="a">A</TabsTrigger>
      </List>
    </Tabs>
  );

  it("have the variant of their place with no theme, and with the two of this package", () => {
    for (const theme of [undefined, "classic", "middag"]) {
      expect(variantOf(blockOfTabs, theme)).toBe("line");
      for (const List of [TabsList, SlidingTabsList]) {
        expect(variantOf(list({}, List), theme)).toBe("default");
        expect(variantOf(list({ defaultVariant: "line" }, List), theme)).toBe("line");
      }
    }
  });

  it("take the variant of the theme, and keep the one that the page asks for", () => {
    for (const variant of ["default", "line", "pill"] as const) {
      const theme = `tabs-${variant}`;
      expect(variantOf(blockOfTabs, theme)).toBe(variant);
      for (const List of [TabsList, SlidingTabsList]) {
        expect(variantOf(list({ defaultVariant: "line" }, List), theme)).toBe(variant);
        expect(variantOf(list({ variant: "line" }, List), theme)).toBe("line");
      }
    }
  });

  it("fill the sliding pill with the primary color", () => {
    const { container } = render(list({ variant: "pill" }, SlidingTabsList));
    expect(container.querySelector('[data-slot="tabs-indicator"]')!.classList).toContain(
      "bg-primary",
    );
  });

  it("stay as they are in the date selector, with any theme", () => {
    const { container } = render(
      <MIDDAGThemeProvider theme="tabs-pill">
        <DateSelector />
      </MIDDAGThemeProvider>,
    );
    const lists = [...container.querySelectorAll('[data-slot="tabs-list"]')];
    expect(lists.map((found) => found.getAttribute("data-variant"))).toEqual([
      "default",
      "default",
    ]);
  });

  it("have the line across the page only when they are a line", () => {
    for (const [theme, across] of [
      ["classic", true],
      ["tabs-pill", false],
      ["tabs-default", false],
    ] as const) {
      const { container } = render(
        <MIDDAGThemeProvider theme={theme}>{blockOfTabs}</MIDDAGThemeProvider>,
      );
      const classList = container.querySelector('[data-slot="tabs-list"]')!.classList;
      expect(["w-full", "border-b"].map((name) => classList.contains(name))).toEqual([
        across,
        across,
      ]);
      cleanup();
    }
  });
});

describe("Card", () => {
  const borderless = (element: ReactElement, theme?: string) =>
    classes(element, theme).split(" ").includes("[--_card-border:transparent]");

  it("has its border with no theme, and with the two of this package", () => {
    for (const theme of [undefined, "classic", "middag"])
      expect(borderless(<Card>x</Card>, theme)).toBe(false);
  });

  it("follows the theme, and the page before it", () => {
    expect(borderless(<Card>x</Card>, "opposite")).toBe(true);
    expect(borderless(<Card bordered>x</Card>, "opposite")).toBe(false);
    expect(borderless(<Card bordered={false}>x</Card>, "classic")).toBe(true);
  });
});
