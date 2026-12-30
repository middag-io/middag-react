"use client";

import { useCallback, useEffect, useMemo, useState, type ReactNode } from "react";

import {
  EditablePanelContext,
  type EditablePanelConfig,
  type EditablePanelContextValue,
  type EditablePanelDescriptor,
  type EditablePanelOpenOptions,
} from "@/base/context/EditablePanelContext";
import { acceptSave } from "@/base/hooks/useUnsavedChanges";
import type { Size } from "@/contracts/generated";
import type { PanelRecord } from "@/lib/actions/panel-record";
import type { PanelSource } from "@/lib/actions/resolve-action-target";
import { trackedFetch } from "@/lib/host-pending";
import { router } from "@/lib/transport";

interface EditablePanelProviderProps {
  config: EditablePanelConfig;
  children: ReactNode;
}

/**
 * Interpolate the `{id}` token in an endpoint template.
 *
 * The id is percent-encoded as a path segment: an id with a `/` would
 * otherwise walk the URL into another route, and a space would make it
 * invalid. `encodeURIComponent` is the right tool for a segment — it escapes
 * `/` and `?`, which `encodeURI` leaves alone.
 */
function withId(endpoint: string, id: string | number): string {
  return endpoint.replace("{id}", encodeURIComponent(String(id)));
}

/** The GET url of this opening, or null when the URLs still need an id. */
function urlFor(endpoint: string | undefined, id: string | number | null): string | null {
  if (!endpoint) return null;
  if (id !== null) return withId(endpoint, id);
  return endpoint.includes("{id}") ? null : endpoint;
}

function warn(message: string): void {
  if (!import.meta.env.DEV) return;
  console.warn(`[@middag-io/react] ${message} Docs: https://ui-docs.middag.io/reference/blocks`);
}

/** How the diagnostics name the record of an opening. */
function nameOf(record: PanelRecord | null): string {
  if (record === null) return "no record";
  return record.type === undefined ? `the record "${record.id}"` : `${record.type} "${record.id}"`;
}

/**
 * EditablePanelProvider — free provider that fills EditablePanelContext with real
 * data fetching + submission. Mounted by the shell whenever the page can open a
 * panel: because it ships an `editablePanel` config, or because an action
 * carries its own URLs (UI-006). Does NOT render the panel — InlineEditablePanel
 * renders as a flex sibling and reads the same context via useEditablePanel().
 *
 * Each opening has one source. The action that opens the panel may carry its
 * own `endpoint`, `submitEndpoint` and `submitMethod`, and then the page config
 * gives only its `width`; otherwise the page config is the source, hybrid as
 * before (D-02): an inline `descriptor` is used verbatim, else the descriptor is
 * fetched from `endpoint`. Submission goes through the transport (same
 * transport as the form_panel block), so hosts get server-driven refresh +
 * validation errors for free.
 *
 * A panel opened with no record is a fixed resource — a create form, a settings
 * screen. Its URLs must carry no `{id}`: an opening or a save that still needs
 * one is refused with a development diagnostic, and the client never sends a
 * literal `{id}`.
 */
export function EditablePanelProvider({ config, children }: EditablePanelProviderProps) {
  const [selectedId, setSelectedId] = useState<string | number | null>(null);
  const [selectedType, setSelectedType] = useState<string | null>(null);
  const [source, setSource] = useState<PanelSource | undefined>(undefined);
  const [descriptor, setDescriptor] = useState<EditablePanelDescriptor | null>(
    config.descriptor ?? null,
  );
  const [loading, setLoading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [size, setSize] = useState<Size | undefined>(undefined);
  const [isOpen, setIsOpen] = useState(false);

  // The page's inline descriptor belongs to the page source. An action that
  // carries its own endpoint asked for that form, not for the page's.
  const inlineDescriptor = source ? undefined : config.descriptor;
  const endpoint = source?.endpoint ?? config.endpoint;

  const open = useCallback(
    (record: PanelRecord | null, options?: EditablePanelOpenOptions) => {
      const openingSource = options?.source;
      const openingInline = openingSource ? undefined : config.descriptor;
      const openingEndpoint = openingSource?.endpoint ?? config.endpoint;
      const id = record?.id ?? null;

      // An inline descriptor needs no URL at all, so it opens on anything.
      if (!openingInline) {
        if (!openingEndpoint) {
          warn(
            `The editable panel cannot open on ${nameOf(record)}: the action carries no ` +
              "`endpoint` and the page ships no `editablePanel` config to fall back on.",
          );
          return;
        }

        if (urlFor(openingEndpoint, id) === null) {
          warn(
            `The editable panel cannot open on ${nameOf(record)}: "${openingEndpoint}" still ` +
              "needs an id, and no record was given. A panel opened with no record is a fixed " +
              "resource — its `endpoint` and `submitEndpoint` must carry no `{id}`.",
          );
          return;
        }
      }

      setSelectedId(id);
      setSelectedType(record?.type ?? null);
      setSource(openingSource);
      setIsOpen(true);
      setErrors({});
      setSize(options?.size);

      if (openingInline) {
        setDescriptor(openingInline);
        return;
      }

      setDescriptor(null);
      setLoading(true);
    },
    [config.descriptor, config.endpoint],
  );

  const close = useCallback(() => {
    setSelectedId(null);
    setSelectedType(null);
    setSource(undefined);
    setIsOpen(false);
    setDescriptor(config.descriptor ?? null);
  }, [config.descriptor]);

  // Fetch the descriptor of the opening (endpoint source only). Keyed on
  // `isOpen` as well as on the id: a fixed resource opens with no id, and
  // waiting for one would leave it loading forever.
  useEffect(() => {
    if (!isOpen || inlineDescriptor) return;

    const url = urlFor(endpoint, selectedId);
    if (url === null) return;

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
  }, [isOpen, selectedId, inlineDescriptor, endpoint]);

  const submit = useCallback(
    (values: Record<string, unknown>) => {
      if (!isOpen) return;

      const base = source
        ? (source.submitEndpoint ?? source.endpoint)
        : (config.submitEndpoint ?? config.endpoint);

      // An empty save URL is not "no save configured": on a row surface the
      // target's URLs go through `{field}` interpolation, and a field the row
      // does not carry leaves an empty string behind. Saving to "" would post
      // to the current page; returning without a word is the dead click this
      // panel is meant not to have.
      if (!base) {
        warn(
          `The editable panel cannot save ${nameOf(
            selectedId === null ? null : { id: selectedId },
          )}: it has no save URL. The action carries none, the page \`editablePanel\` ships ` +
            "none, or a `{field}` in the action's URL is a field this row does not carry.",
        );
        return;
      }

      // Opened with no record, the save URL has nothing to interpolate: it must
      // already be absolute. Sending a URL with the literal `{id}` in it would
      // reach the wrong place, so the save is refused and says why.
      const url = urlFor(base, selectedId);
      if (url === null) {
        warn(
          `The editable panel cannot save: "${base}" still needs an id and the panel was ` +
            "opened with no record. A panel opened as a fixed resource needs a " +
            "`submitEndpoint` that carries no `{id}`.",
        );
        return;
      }

      const method = source ? (source.submitMethod ?? "post") : (config.submitMethod ?? "post");
      setSaving(true);
      setErrors({});
      router[method](url, values as Record<string, string>, {
        preserveScroll: true,
        preserveState: true,
        onSuccess: () => close(),
        onAccepted: () => acceptSave(close),
        onError: setErrors,
        onFinish: () => setSaving(false),
      });
    },
    [
      isOpen,
      selectedId,
      source,
      config.submitEndpoint,
      config.endpoint,
      config.submitMethod,
      close,
    ],
  );

  const ctx = useMemo<EditablePanelContextValue>(
    () => ({
      selectedId,
      selectedType,
      isOpen,
      open,
      close,
      enabled: true,
      descriptor,
      loading,
      saving,
      submit,
      errors,
      width: config.width ?? 420,
      size,
    }),
    [
      selectedId,
      selectedType,
      isOpen,
      open,
      close,
      descriptor,
      loading,
      saving,
      submit,
      errors,
      config.width,
      size,
    ],
  );

  return <EditablePanelContext.Provider value={ctx}>{children}</EditablePanelContext.Provider>;
}
