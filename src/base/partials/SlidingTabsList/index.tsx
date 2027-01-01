/**
 * SlidingTabsList — a TabsList whose active-tab indicator slides to the tab
 * that was picked (a block in the default variant, a line in the line variant, a
 * pill in the pill variant), horizontally and vertically.
 *
 * Every tab takes the width of the widest, so the indicator only moves and the
 * motion is a transform (component-decisions.css). No motion on first paint or
 * under prefers-reduced-motion. A drop-in for TabsList inside Tabs.
 */

import {
  useLayoutEffect,
  useRef,
  useState,
  type ComponentProps,
  type CSSProperties,
  type ReactElement,
} from "react";

import { useThemeOverrides } from "@/base/theme/theme-context";
import { cn } from "@/lib/utils";
import { TabsList } from "@/primitives/reui/tabs";

export type SlidingTabsListProps = ComponentProps<typeof TabsList> & {
  /** Classes for the indicator, e.g. its color ("bg-primary"). */
  indicatorClassName?: string;
};

interface Box {
  x: number;
  y: number;
  w: number;
  h: number;
  vertical: boolean;
}

export function SlidingTabsList({
  variant: asked,
  defaultVariant = "default",
  className,
  indicatorClassName,
  children,
  ...props
}: SlidingTabsListProps): ReactElement {
  const { tabs } = useThemeOverrides();
  const themed = tabs.variant === "auto" ? defaultVariant : tabs.variant;
  const variant = asked === undefined ? themed : asked;
  const ref = useRef<HTMLDivElement>(null);
  const [box, setBox] = useState<Box>({ x: 0, y: 0, w: 0, h: 0, vertical: false });
  // No transition on the first measure, so the indicator does not fly in on load.
  const [ready, setReady] = useState(false);

  useLayoutEffect(() => {
    const list = ref.current;
    if (!list) return;
    const measure = (): void => {
      const active = list.querySelector<HTMLElement>(
        '[data-slot="tabs-trigger"][data-state="active"]',
      );
      if (!active) return;
      setBox({
        x: active.offsetLeft,
        y: active.offsetTop,
        w: active.offsetWidth,
        h: active.offsetHeight,
        vertical: list.getAttribute("aria-orientation") === "vertical",
      });
    };
    measure();
    const frame = requestAnimationFrame(() => setReady(true));
    const mutations = new MutationObserver(measure);
    mutations.observe(list, { subtree: true, attributes: true, attributeFilter: ["data-state"] });
    const sizes = typeof ResizeObserver === "undefined" ? null : new ResizeObserver(measure);
    sizes?.observe(list);
    list.querySelectorAll('[data-slot="tabs-trigger"]').forEach((t) => sizes?.observe(t));
    // Radix focuses a trigger from script on mousedown, which the browser treats as
    // keyboard-style focus and rings. Mark focus that came from a pointer so the
    // ring shows only for keyboard focus (component-decisions.css).
    const POINTER = "data-pointer-focus";
    const onPointerDown = (e: PointerEvent): void => {
      const trigger = (e.target as HTMLElement | null)?.closest('[data-slot="tabs-trigger"]');
      list.querySelectorAll(`[${POINTER}]`).forEach((t) => t.removeAttribute(POINTER));
      trigger?.setAttribute(POINTER, "");
    };
    const clearPointer = (): void =>
      list.querySelectorAll(`[${POINTER}]`).forEach((t) => t.removeAttribute(POINTER));
    list.addEventListener("pointerdown", onPointerDown);
    list.addEventListener("keydown", clearPointer);
    list.addEventListener("focusout", clearPointer);

    return () => {
      cancelAnimationFrame(frame);
      mutations.disconnect();
      sizes?.disconnect();
      list.removeEventListener("pointerdown", onPointerDown);
      list.removeEventListener("keydown", clearPointer);
      list.removeEventListener("focusout", clearPointer);
    };
  }, []);

  const line = variant === "line";
  // Line variant: a 2px line under the tab (horizontal) or beside it (vertical).
  const style = (
    line
      ? box.vertical
        ? {
            "--tab-x": `${box.x + box.w + 2}px`,
            "--tab-y": `${box.y}px`,
            "--tab-w": "2px",
            "--tab-h": `${box.h}px`,
          }
        : {
            "--tab-x": `${box.x}px`,
            "--tab-y": `${box.y + box.h + 3}px`,
            "--tab-w": `${box.w}px`,
            "--tab-h": "2px",
          }
      : {
          "--tab-x": `${box.x}px`,
          "--tab-y": `${box.y}px`,
          "--tab-w": `${box.w}px`,
          "--tab-h": `${box.h}px`,
        }
  ) as CSSProperties;

  return (
    <TabsList
      ref={ref}
      variant={variant}
      data-tabs-indicator=""
      className={cn("relative", className)}
      {...props}
    >
      <span
        aria-hidden
        data-slot="tabs-indicator"
        data-ready={ready}
        className={cn(
          line && "bg-foreground rounded-round",
          variant === "pill" && "bg-primary rounded-round",
          !line && variant !== "pill" && "bg-background dark:bg-input/30 rounded-small",
          indicatorClassName,
        )}
        style={style}
      />
      {children}
    </TabsList>
  );
}
