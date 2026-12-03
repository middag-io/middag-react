import { describe, expect, it } from "vitest";

import { resolveEmphasis, resolveTone, toneBadgeClass, toneStyle } from "@/base/utils/tone";

describe("resolveTone", () => {
  it.each(["neutral", "info", "success", "warning", "danger"])(
    "keeps the known tone %s",
    (tone) => {
      expect(resolveTone(tone)).toBe(tone);
    },
  );

  it("degrades an unknown tone to neutral", () => {
    expect(resolveTone("plasma")).toBe("neutral");
    // Old status intents are not tones any more.
    expect(resolveTone("destructive")).toBe("neutral");
  });

  it("degrades a missing tone to neutral", () => {
    expect(resolveTone(undefined)).toBe("neutral");
    expect(resolveTone(null)).toBe("neutral");
  });
});

describe("toneStyle", () => {
  it("styles danger with the destructive palette", () => {
    const style = toneStyle("danger");
    expect(style.pill).toContain("bg-destructive-subtle");
    expect(style.solid).toBe("bg-destructive");
    expect(style.accent).toContain("border-l-destructive");
  });

  it("styles an unknown tone exactly like neutral", () => {
    expect(toneStyle("plasma")).toEqual(toneStyle("neutral"));
    expect(toneStyle(undefined)).toEqual(toneStyle("neutral"));
  });
});

describe("resolveEmphasis / toneBadgeClass", () => {
  it("keeps the known emphasis levels", () => {
    expect(resolveEmphasis("subtle")).toBe("subtle");
    expect(resolveEmphasis("strong")).toBe("strong");
  });

  it("falls back to subtle for an unknown or missing emphasis", () => {
    expect(resolveEmphasis("loud")).toBe("subtle");
    expect(resolveEmphasis(undefined)).toBe("subtle");
  });

  it("uses the solid fill for strong and the pill for subtle", () => {
    expect(toneBadgeClass("success", "strong")).toContain("bg-success");
    expect(toneBadgeClass("success", "strong")).toContain("text-success-foreground");
    expect(toneBadgeClass("success", "subtle")).toBe(toneStyle("success").pill);
    expect(toneBadgeClass("success", "loud")).toBe(toneStyle("success").pill);
  });

  it("draws a strong warning badge with dark readable text, not white", () => {
    const cls = toneBadgeClass("warning", "strong");
    expect(cls).toContain("bg-warning");
    expect(cls).toContain("text-warning-foreground");
    expect(cls).not.toContain("text-white");
  });
});
