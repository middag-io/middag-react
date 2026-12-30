/**
 * ChartBlock — free-tier chart renderer (line / bar / area). Reads the
 * middag-php-ui `chart` wire shape: { chartType, categoryKey, series, data }.
 * The premium `chart_panel` (pie, playground, richer config) lives in
 * @middag-io/react-pro.
 *
 * Series beyond the 8 chart colours are told apart by a texture (bars) or a
 * dash (lines and areas), and the legend shows the same swatch: see
 * chart-series-style.ts (middag-react#206).
 */

import { useId, type ReactElement } from "react";
import { Area, AreaChart, Bar, BarChart, CartesianGrid, Line, LineChart, XAxis } from "recharts";

import {
  DASH_ARRAY,
  seriesStyle,
  type BarTexture,
  type SeriesStyle,
} from "@/base/blocks/chart-series-style";
import type { ChartBlockData } from "@/contracts/block-data";
import type { BlockProps } from "@/engine/registries";
import { renderLabel } from "@/i18n/render-label";
import { useTranslation } from "@/i18n/useTranslation";
import {
  ChartContainer,
  ChartLegend,
  ChartLegendContent,
  ChartTooltip,
  ChartTooltipContent,
  type ChartConfig,
} from "@/primitives/reui/chart";

/** The lines drawn over a texture tile, in the page background colour. */
function TextureMarks({ texture }: { texture: BarTexture }): ReactElement | null {
  const ink = "var(--background)";
  if (texture === "diagonal" || texture === "horizontal") {
    return <line x1="0" y1="3" x2="6" y2="3" stroke={ink} strokeWidth="1.5" />;
  }
  if (texture === "dots") return <circle cx="3" cy="3" r="1.2" fill={ink} />;
  return null;
}

/** One texture tile per textured series, coloured by the series colour. */
function TexturePatterns({
  ids,
  series,
}: {
  ids: (key: string) => string;
  series: Array<{ key: string; style: SeriesStyle }>;
}): ReactElement {
  return (
    <defs>
      {series
        .filter((s) => s.style.texture !== "plain")
        .map((s) => (
          <pattern
            key={s.key}
            id={ids(s.key)}
            width="6"
            height="6"
            patternUnits="userSpaceOnUse"
            patternTransform={s.style.texture === "diagonal" ? "rotate(45)" : undefined}
          >
            <rect width="6" height="6" fill={`var(--color-${s.key})`} />
            <TextureMarks texture={s.style.texture} />
          </pattern>
        ))}
    </defs>
  );
}

export function ChartBlock({ block }: BlockProps<ChartBlockData>): ReactElement {
  const { t } = useTranslation();
  const { chartType, categoryKey, series, data, options } = block.data;
  const uid = useId().replace(/[^a-zA-Z0-9_-]/g, "");
  const patternId = (key: string) => `chart-${uid}-${key}`;

  const styled = series.map((s, i) => ({ ...s, style: seriesStyle(i) }));
  const paint = (s: (typeof styled)[number]) =>
    chartType === "bar" && s.style.texture !== "plain"
      ? `url(#${patternId(s.key)})`
      : `var(--color-${s.key})`;

  const config: ChartConfig = Object.fromEntries(
    styled.map((s) => [
      s.key,
      {
        label: renderLabel(s.label, t),
        color: s.color ?? `var(--chart-${s.style.color})`,
        // The legend swatch repeats the series texture or dash.
        icon: () =>
          chartType === "bar" ? (
            <svg viewBox="0 0 12 12" aria-hidden="true">
              <rect width="12" height="12" rx="2" fill={paint(s)} />
            </svg>
          ) : (
            <svg viewBox="0 0 12 12" aria-hidden="true">
              <line
                x1="0"
                y1="6"
                x2="12"
                y2="6"
                stroke={`var(--color-${s.key})`}
                strokeWidth="2"
                strokeDasharray={DASH_ARRAY[s.style.dash]}
              />
            </svg>
          ),
      },
    ]),
  );

  const showGrid = options?.showGrid ?? true;
  const showLegend = options?.showLegend ?? series.length > 1;

  const grid = showGrid ? <CartesianGrid vertical={false} /> : null;
  const axis = <XAxis dataKey={categoryKey} tickLine={false} axisLine={false} tickMargin={8} />;
  const tooltip = <ChartTooltip content={<ChartTooltipContent />} />;
  // The legend follows the series order: recharts sorts it by data key,
  // which put series 10 right after series 1.
  const order = new Map(series.map((s, i) => [s.key, i]));
  const legend = showLegend ? (
    <ChartLegend
      // Wraps instead of running past the chart with many series.
      content={<ChartLegendContent className="flex-wrap gap-x-4 gap-y-1" />}
      itemSorter={(item) => order.get(String(item.dataKey)) ?? series.length}
    />
  ) : null;

  return (
    <ChartContainer config={config}>
      {chartType === "bar" ? (
        <BarChart data={data}>
          <TexturePatterns ids={patternId} series={styled} />
          {grid}
          {axis}
          {tooltip}
          {legend}
          {styled.map((s) => (
            <Bar key={s.key} dataKey={s.key} fill={paint(s)} radius={4} />
          ))}
        </BarChart>
      ) : chartType === "area" ? (
        <AreaChart data={data}>
          {grid}
          {axis}
          {tooltip}
          {legend}
          {styled.map((s) => (
            <Area
              key={s.key}
              dataKey={s.key}
              stroke={`var(--color-${s.key})`}
              strokeDasharray={DASH_ARRAY[s.style.dash]}
              fill={`var(--color-${s.key})`}
              fillOpacity={0.2}
            />
          ))}
        </AreaChart>
      ) : (
        <LineChart data={data}>
          {grid}
          {axis}
          {tooltip}
          {legend}
          {styled.map((s) => (
            <Line
              key={s.key}
              dataKey={s.key}
              stroke={`var(--color-${s.key})`}
              strokeDasharray={DASH_ARRAY[s.style.dash]}
              dot={false}
            />
          ))}
        </LineChart>
      )}
    </ChartContainer>
  );
}
