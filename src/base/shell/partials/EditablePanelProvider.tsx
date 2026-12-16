"use client";

import { useCallback, useEffect, useMemo, useState, type ReactNode } from "react";
import { router } from "@inertiajs/core";

import type { Size } from "@/contracts/generated";
import { trackedFetch } from "@/lib/host-pending";

import {
  EditablePanelContext,
  type EditablePanelConfig,
  type EditablePanelContextValue,
  type EditablePanelDescriptor,
  type EditablePanelOpenOptions,
} from "./EditablePanelContext";

interface EditablePanelProviderProps {
  config: EditablePanelConfig;
  children: ReactNode;
}

/** Interpolate the `{id}` token in an endpoint template. */
function withId(endpoint: string, id: string | number): string {
  return endpoint.replace("{id}", String(id));
}

/**
 * EditablePanelProvider — free provider that fills EditablePanelContext with real
 * data fetching + submission. Mounted by the shell when the page ships an
 * `editablePanel` config. Does NOT render the panel — InlineEditablePanel renders
 * as a flex sibling and reads the same context via useEditablePanel().
 *
 * Source is hybrid (D-02): an inline `descriptor` is used verbatim; otherwise the
 * descriptor is fetched per-id from `endpoint`. Submission goes through the
 * Inertia router (same transport as the form_panel block), so hosts get
 * server-driven refresh + validation errors for free.
 */
export function EditablePanelProvider({ config, children }: EditablePanelProviderProps) {
  const [selectedId, setSelectedId] = useState<string | number | null>(null);
  const [descriptor, setDescriptor] = useState<EditablePanelDescriptor | null>(
    config.descriptor ?? null,
  );
  const [loading, setLoading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [size, setSize] = useState<Size | undefined>(undefined);
  const [isOpen, setIsOpen] = useState(false);

  const open = useCallback(
    (id: string | number | null, options?: EditablePanelOpenOptions) => {
      // With no id there is nothing to interpolate into the endpoint, so the
      // panel can only show an inline descriptor. Without one it stays shut
      // and says so, rather than opening empty.
      if (id === null && !config.descriptor) {
        if (import.meta.env.DEV) {
          console.warn(
            "[@middag-io/react] The editable panel was opened with no id, and the page " +
              "ships no inline `descriptor` to show — only an endpoint, which needs one. " +
              "Docs: https://ui-docs.middag.io/reference/blocks",
          );
        }
        return;
      }

      setSelectedId(id);
      setIsOpen(true);
      setSize(options?.size);
      // Inline descriptor (contract-embedded) — no round-trip.
      if (config.descriptor) {
        setDescriptor(config.descriptor);
        return;
      }
      if (config.endpoint) setLoading(true);
    },
    [config.descriptor, config.endpoint],
  );

  const close = useCallback(() => {
    setSelectedId(null);
    setIsOpen(false);
    if (!config.descriptor) setDescriptor(null);
  }, [config.descriptor]);

  // Fetch the descriptor for the selected id (endpoint source only).
  useEffect(() => {
    if (selectedId === null || config.descriptor || !config.endpoint) return;

    const url = withId(config.endpoint, selectedId);
    let cancelled = false;

    trackedFetch(url, {
      headers: { Accept: "application/json", "X-Requested-With": "XMLHttpRequest" },
    })
      .then((r) => r.json())
      .then((json: EditablePanelDescriptor) => {
        if (!cancelled) setDescriptor(json);
      })
      .catch(() => {
        if (!cancelled) setDescriptor(null);
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });

    return () => {
      cancelled = true;
    };
  }, [selectedId, config.descriptor, config.endpoint]);

  const submit = useCallback(
    (values: Record<string, unknown>) => {
      if (!isOpen) return;
      const base = config.submitEndpoint ?? config.endpoint;
      if (!base) return;
      // Opened with no id, the endpoint has nothing to interpolate: it must
      // already be absolute. Posting a URL with the literal `{id}` in it would
      // reach the wrong place, so the save is refused and says why.
      const url = selectedId === null ? base : withId(base, selectedId);
      if (url.includes("{id}")) {
        if (import.meta.env.DEV) {
          console.warn(
            `[@middag-io/react] The editable panel cannot save: "${base}" still needs an ` +
              "id and the panel was opened without one. A panel opened from an inline " +
              "descriptor needs a `submitEndpoint` that carries no `{id}`. " +
              "Docs: https://ui-docs.middag.io/reference/blocks",
          );
        }
        return;
      }
      const method = config.submitMethod ?? "post";
      setSaving(true);
      router[method](url, values as Record<string, string>, {
        preserveScroll: true,
        preserveState: true,
        onSuccess: () => close(),
        onFinish: () => setSaving(false),
      });
    },
    [isOpen, selectedId, config.submitEndpoint, config.endpoint, config.submitMethod, close],
  );

  const ctx = useMemo<EditablePanelContextValue>(
    () => ({
      selectedId,
      isOpen,
      open,
      close,
      enabled: true,
      descriptor,
      loading,
      saving,
      submit,
      width: config.width ?? 420,
      size,
    }),
    [selectedId, isOpen, open, close, descriptor, loading, saving, submit, config.width, size],
  );

  return <EditablePanelContext.Provider value={ctx}>{children}</EditablePanelContext.Provider>;
}
