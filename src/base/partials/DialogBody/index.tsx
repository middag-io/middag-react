/**
 * DialogBody — the scrolling part of a dialog.
 *
 * Only the body scrolls: header and footer stay in place. A line appears on the
 * top or bottom edge while content is hidden on that side. Pair it with a
 * DialogContent laid out as a column with a max height, e.g.
 * `<DialogContent className="flex max-h-[85vh] flex-col">`. The width comes
 * from the named dialog sizes (`dialogSizeClass`, `--dialog-width-*`).
 */

import { useEffect, useRef, useState, type ComponentProps, type ReactElement } from "react";

import { cn } from "@/lib/utils";

export type DialogBodyProps = ComponentProps<"div">;

export function DialogBody({ className, children, ...props }: DialogBodyProps): ReactElement {
  const ref = useRef<HTMLDivElement>(null);
  const [cut, setCut] = useState({ top: false, bottom: false });

  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const update = (): void =>
      setCut({
        top: el.scrollTop > 1,
        bottom: el.scrollTop + el.clientHeight < el.scrollHeight - 1,
      });
    update();
    el.addEventListener("scroll", update, { passive: true });
    const observer = typeof ResizeObserver === "undefined" ? null : new ResizeObserver(update);
    observer?.observe(el);
    return () => {
      el.removeEventListener("scroll", update);
      observer?.disconnect();
    };
  }, []);

  return (
    <div
      ref={ref}
      data-slot="dialog-body"
      data-cut-top={cut.top || undefined}
      data-cut-bottom={cut.bottom || undefined}
      className={cn("min-h-0 flex-1 overflow-y-auto", className)}
      {...props}
    >
      {children}
    </div>
  );
}
