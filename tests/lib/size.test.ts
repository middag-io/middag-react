import { describe, expect, it } from "vitest";

import { dialogSizeClass, drawerWidth, resolveSize } from "@/base/utils/size";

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
