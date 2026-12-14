"use client";

import {
  CircleCheckIcon,
  InfoIcon,
  Loader2Icon,
  OctagonXIcon,
  TriangleAlertIcon,
} from "lucide-react";
import { createPortal } from "react-dom";
import { Toaster as Sonner, type ToasterProps } from "sonner";
import {
  getStoredAppearance,
  getEffectiveTheme,
} from "@/base/theme/appearance";
import { useIsDark } from "@/base/hooks/useIsDark";
import { getPortalContainer } from "@/lib/portal-container";

const Toaster = ({ ...props }: ToasterProps) => {
  // Subscribe to the <html> dark class so the toaster follows a theme applied
  // after its first render (server-declared appearance, a toggle, host CSS),
  // even when the shell around it does not re-render.
  useIsDark();
  const theme = getEffectiveTheme(getStoredAppearance());

  const toaster = (
    <Sonner
      theme={theme as ToasterProps["theme"]}
      className="toaster group"
      icons={{
        success: <CircleCheckIcon className="size-4" />,
        info: <InfoIcon className="size-4" />,
        warning: <TriangleAlertIcon className="size-4" />,
        error: <OctagonXIcon className="size-4" />,
        loading: <Loader2Icon className="size-4 animate-spin" />,
      }}
      style={
        {
          "--normal-bg": "var(--popover)",
          "--normal-text": "var(--popover-foreground)",
          "--normal-border": "var(--border)",
          "--border-radius": "var(--radius)",
        } as React.CSSProperties
      }
      {...props}
    />
  );

  const container = getPortalContainer();
  if (!container) return null;

  return createPortal(toaster, container);
};

export { Toaster };
