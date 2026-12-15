import { describe, expect, it } from "vitest";

import { dialogSizeClass, drawerWidth, drawerWidthStyle, resolveSize } from "@/base/utils/size";

describe("resolveSize", () => {
  it.each(["xs", "sm", "md", "lg", "xl", "full"])("keeps the known size %s", (size) => {
    expect(resolveSize(size)).toBe(size);
  });

  it("drops an unknown size", () => {
    expect(resolveSize("gigantic")).toBeUndefined();
    expect(resolveSize(undefined)).toBeUndefined();
  });
});

describe("dialogSizeClass", () => {
  it("maps each known size to its own width", () => {
    const classes = ["xs", "sm", "md", "lg", "xl", "full"].map(dialogSizeClass);
    expect(new Set(classes).size).toBe(6);
  });

  it.each(["xs", "sm", "md", "lg", "xl", "full"])(
    "reads the %s width from its variable",
    (size) => {
      expect(dialogSizeClass(size)).toBe(`sm:max-w-(--dialog-width-${size})`);
    },
  );

  it("gives an unknown or missing size the default (md) width", () => {
    expect(dialogSizeClass("gigantic")).toBe(dialogSizeClass("md"));
    expect(dialogSizeClass(undefined)).toBe(dialogSizeClass("md"));
  });
});

describe("drawerWidth", () => {
  it("lets a known size prevail over the configured width", () => {
    expect(drawerWidth("lg", 420)).toBe(640);
    expect(drawerWidth("xs", 900)).toBe(320);
    expect(drawerWidth("full", 420)).toBe("100vw");
  });

  it("falls back to the configured width for an unknown or missing size", () => {
    expect(drawerWidth("gigantic", 420)).toBe(420);
    expect(drawerWidth(undefined, 500)).toBe(500);
  });
});

describe("drawerWidthStyle", () => {
  it.each([
    ["xs", "var(--drawer-width-xs, 320px)"],
    ["sm", "var(--drawer-width-sm, 384px)"],
    ["md", "var(--drawer-width-md, 480px)"],
    ["lg", "var(--drawer-width-lg, 640px)"],
    ["xl", "var(--drawer-width-xl, 800px)"],
    ["full", "var(--drawer-width-full, 100vw)"],
  ])("reads the %s width from its variable, with the default as fallback", (size, css) => {
    expect(drawerWidthStyle(size, 420)).toBe(css);
  });

  it("falls back to the configured width for an unknown or missing size", () => {
    expect(drawerWidthStyle("gigantic", 420)).toBe(420);
    expect(drawerWidthStyle(undefined, 500)).toBe(500);
  });
});
