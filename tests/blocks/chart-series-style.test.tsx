/**
 * Chart series beyond colour (#206, a decision of the design owner): series 1
 * to 8 are the 8 colours, plain; 9 to 16 repeat the colours with the first
 * texture or dash; the dotted style comes last.
 */

import { cleanup, render } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import "../setup";

import { seriesStyle } from "@/base/blocks/chart-series-style";

import { block } from "../helpers";

describe("seriesStyle", () => {
  it("keeps the first 8 series plain, each in its own colour", () => {
    for (let i = 0; i < 8; i++) {
      expect(seriesStyle(i)).toEqual({ color: i + 1, texture: "plain", dash: "solid" });
    }
  });

  it("gives series 9 the first colour with the first texture and dash", () => {
    expect(seriesStyle(8)).toEqual({ color: 1, texture: "diagonal", dash: "dashed" });
    expect(seriesStyle(15)).toEqual({ color: 8, texture: "diagonal", dash: "dashed" });
  });

  it("moves to the next texture every 8 series, with the dotted style last", () => {
    expect(seriesStyle(16)).toMatchObject({ color: 1, texture: "horizontal", dash: "dash-dot" });
    expect(seriesStyle(24)).toMatchObject({ color: 1, texture: "dots", dash: "dotted" });
    expect(seriesStyle(31)).toMatchObject({ color: 8, texture: "dots", dash: "dotted" });
    // After the dotted style the cycle starts again.
    expect(seriesStyle(32)).toMatchObject({ color: 1, texture: "plain", dash: "solid" });
  });
});

/** Legend label → an attribute of its swatch (the legend is not in series order). */
function legendSwatches(
  container: HTMLElement,
  shape: "rect" | "line",
  attribute: string,
): Record<string, string | null> {
  const out: Record<string, string | null> = {};
  for (const svg of Array.from(container.querySelectorAll(".recharts-legend-wrapper svg"))) {
    const item = svg.parentElement!;
    out[item.textContent ?? ""] = svg.querySelector(shape)?.getAttribute(attribute) ?? null;
  }
  return out;
}

describe("ChartBlock series styles", () => {
  let rectSpy: ReturnType<typeof vi.spyOn>;

  beforeEach(() => {
    // recharts renders nothing in a 0x0 jsdom box (see chart.test.tsx).
    rectSpy = vi.spyOn(Element.prototype, "getBoundingClientRect").mockReturnValue({
      width: 800,
      height: 300,
      top: 0,
      left: 0,
      right: 800,
      bottom: 300,
      x: 0,
      y: 0,
      toJSON: () => {},
    } as DOMRect);
  });

  afterEach(() => {
    rectSpy.mockRestore();
    cleanup();
  });

  const tenSeries = Array.from({ length: 10 }, (_, i) => ({
    key: `s${i + 1}`,
    label: `S${i + 1}`,
  }));
  const data = [Object.fromEntries([["m", "Jan"], ...tenSeries.map((s, i) => [s.key, 10 + i])])];

  it("fills bar series 9 and 10 with the diagonal texture and the first 8 with plain colour", async () => {
    const { ChartBlock } = await import("@/base/blocks/ChartBlock");
    const { container } = render(
      <ChartBlock
        block={block("chart", "c", {
          chartType: "bar",
          categoryKey: "m",
          series: tenSeries,
          data,
        })}
      />,
    );

    const patterns = Array.from(container.querySelectorAll("pattern"));
    expect(patterns).toHaveLength(2);
    expect(patterns.every((p) => p.getAttribute("patternTransform") === "rotate(45)")).toBe(true);
    expect(patterns[0].querySelector("rect")?.getAttribute("fill")).toBe("var(--color-s9)");

    // The legend swatches carry the same fill as the bars (jsdom does not lay
    // the bars out, the legend it does).
    const swatch = legendSwatches(container, "rect", "fill");
    expect(Object.keys(swatch)).toHaveLength(10);
    expect(swatch.S1).toBe("var(--color-s1)");
    expect(swatch.S8).toBe("var(--color-s8)");
    expect(swatch.S9).toBe(`url(#${patterns[0].id})`);
    expect(swatch.S10).toBe(`url(#${patterns[1].id})`);
  });

  it("dashes line series 9 and after, and the legend repeats the dash", async () => {
    const { ChartBlock } = await import("@/base/blocks/ChartBlock");
    const { container } = render(
      <ChartBlock
        block={block("chart", "c", {
          chartType: "line",
          categoryKey: "m",
          series: tenSeries,
          data: [...data, { ...data[0], m: "Feb" }],
        })}
      />,
    );

    // The legend follows the series order (recharts sorted it by key: S1, S10, S2…).
    expect(
      Array.from(container.querySelectorAll(".recharts-legend-wrapper svg")).map(
        (svg) => svg.parentElement?.textContent,
      ),
    ).toEqual(tenSeries.map((s) => s.label));
    const dash = legendSwatches(container, "line", "stroke-dasharray");
    for (let i = 1; i <= 8; i++) expect(dash[`S${i}`]).toBeNull();
    expect(dash.S9).toBe("6 4");
    expect(dash.S10).toBe("6 4");
  });
});
