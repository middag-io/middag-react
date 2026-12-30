/**
 * FlashProvider — consumes the flash messages of the page and displays Sonner toasts.
 *
 * Flash messages are server-sent one-shot notifications (success/error/info/warning),
 * each level a list of messages.
 * This provider listens to flash prop changes on each navigation and
 * fires the appropriate toast. Does not re-fire if flash is unchanged.
 */

import { useEffect, useRef, type ReactNode } from "react";
import { toast } from "sonner";

import type { SharedProps } from "@/contracts/shared-props";
import { usePage } from "@/lib/transport-react";

export function FlashProvider({ children }: { children: ReactNode }) {
  const { props } = usePage<SharedProps>();
  const flash = props.flash;

  // Track last processed flash to avoid duplicate toasts on re-renders
  // that are not caused by new navigation (e.g., state updates in parent).
  const lastFlashRef = useRef<typeof flash>(null);

  useEffect(() => {
    if (!flash) return;

    // Stringify comparison — only fire if flash content changed
    if (JSON.stringify(flash) === JSON.stringify(lastFlashRef.current)) return;
    lastFlashRef.current = flash;

    // Each level carries a list of messages: one toast per message. A level
    // that is not an array is ignored, and so is any non-string item.
    const fire = (level: unknown, show: (message: string) => unknown) => {
      if (!Array.isArray(level)) return;
      for (const message of level) if (typeof message === "string") show(message);
    };
    fire(flash.success, toast.success);
    fire(flash.error, toast.error);
    fire(flash.info, toast.info);
    fire(flash.warning, toast.warning);
  }, [flash]);

  return <>{children}</>;
}
