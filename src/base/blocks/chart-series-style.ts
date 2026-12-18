/**
 * How a chart series is told apart beyond its colour (middag-react#206,
 * a decision of the design owner).
 *
 * Series 1 to 8 use the 8 chart colours, plain. Once the colours run out, the
 * next 8 series repeat them with the first texture (bars) or dash (lines), the
 * 8 after that with the second, and so on. The dotted style comes last, and
 * after it the cycle starts again.
 *
 * Bars: plain → diagonal stripes → horizontal stripes → dots.
 * Lines: solid → dashed → dash-dot → dotted.
 */

export const CHART_COLOR_COUNT = 8;

export const BAR_TEXTURES = ["plain", "diagonal", "horizontal", "dots"] as const;
export type BarTexture = (typeof BAR_TEXTURES)[number];

export const LINE_DASHES = ["solid", "dashed", "dash-dot", "dotted"] as const;
export type LineDash = (typeof LINE_DASHES)[number];

/** stroke-dasharray of each line dash (the solid line has none). */
export const DASH_ARRAY: Record<LineDash, string | undefined> = {
  solid: undefined,
  dashed: "6 4",
  "dash-dot": "8 3 2 3",
  dotted: "2 3",
};

export interface SeriesStyle {
  /** 1-based chart colour: var(--chart-N). */
  color: number;
  texture: BarTexture;
  dash: LineDash;
}

/** The style of the series at a 0-based index. */
export function seriesStyle(index: number): SeriesStyle {
  const level = Math.floor(index / CHART_COLOR_COUNT) % BAR_TEXTURES.length;
  return {
    color: (index % CHART_COLOR_COUNT) + 1,
    texture: BAR_TEXTURES[level],
    dash: LINE_DASHES[level],
  };
}
