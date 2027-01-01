"use client";

import {
  useEffect,
  useId,
  useMemo,
  useRef,
  useState,
  type ReactElement,
  type ReactNode,
} from "react";
import type { TFunction } from "i18next";

import { useEditablePanel } from "@/base/context/EditablePanelContext";
import { buildFormSchema } from "@/base/form/form-schema-builder";
import { extractFields, isFieldVisible } from "@/base/form/form-utils";
import { FormField } from "@/base/form/FormField";
import { useUnsavedChanges } from "@/base/hooks/useUnsavedChanges";
import { TruncatedText } from "@/base/partials/TruncatedText";
import { UnsavedChangesDialog } from "@/base/partials/UnsavedChangesDialog";
import { deeperHeadingLevel, type HeadingLevel } from "@/base/utils/heading-level";
import { drawerWidth, drawerWidthStyle } from "@/base/utils/size";
import type { FormErrors, FormFieldNode, FormSchemaNode } from "@/contracts/block-data";
import { renderLabel } from "@/i18n/render-label";
import { resolveFieldError } from "@/i18n/resolve-field-error";
import { useTranslation } from "@/i18n/useTranslation";
import { cn } from "@/lib/utils";
import { Alert, AlertDescription, AlertTitle } from "@/primitives/reui/alert";
import { Button } from "@/primitives/reui/button";

type Values = Record<string, unknown>;

function defaultValueFor(node: FormFieldNode): unknown {
  switch (node.component) {
    case "int":
    case "float":
    case "currency":
    case "slider":
    case "rating":
    case "duration":
      return null;
    case "checkbox":
    case "switch":
      return false;
    case "multiselect":
    case "tags":
      return [];
    default:
      return "";
  }
}

function valueOf(node: FormFieldNode, values: Values): unknown {
  if (Object.prototype.hasOwnProperty.call(values, node.key)) return values[node.key];
  return defaultValueFor(node);
}

/** Whether a field holds something else than what the panel opened with. */
function hasTyped(schema: FormSchemaNode[], values: Values, opened: Values): boolean {
  return extractFields(schema).some((field) => {
    const now = valueOf(field, values);
    const before = valueOf(field, opened) ?? defaultValueFor(field);
    // A chosen file has nothing that JSON writes.
    return now instanceof File || JSON.stringify(now ?? null) !== JSON.stringify(before ?? null);
  });
}

/** Recursively render the schema tree — fields, sections, groups, headers. */
function renderNodes(
  nodes: FormSchemaNode[],
  values: Values,
  errors: Record<string, string>,
  setValue: (key: string, value: unknown) => void,
  t: TFunction,
  headingLevel: HeadingLevel,
): ReactNode {
  const Heading = `h${headingLevel}` as const;
  return nodes.map((node, index) => {
    switch (node.kind) {
      case "field": {
        if (!isFieldVisible(node, values)) return null;
        return (
          <FormField
            key={node.key}
            field={node}
            value={valueOf(node, values)}
            onChange={(val) => setValue(node.key, val)}
            error={errors[node.key]}
            sourceValues={values}
            headingLevel={headingLevel}
          />
        );
      }
      case "header":
        return (
          <Heading key={`header-${index}`} className="text-foreground type-heading-xs pt-2">
            {renderLabel(node.label, t)}
          </Heading>
        );
      case "section": {
        const sectionLabel = renderLabel(node.label, t);
        return (
          <section key={node.id} className="space-y-3">
            {sectionLabel && (
              <Heading className="text-muted-foreground type-body-sm font-medium">
                {sectionLabel}
              </Heading>
            )}
            {renderNodes(
              node.children,
              values,
              errors,
              setValue,
              t,
              sectionLabel ? deeperHeadingLevel(headingLevel) : headingLevel,
            )}
          </section>
        );
      }
      case "group":
        return (
          <div
            key={node.id}
            className={cn(node.columns === 2 ? "grid grid-cols-2 gap-3" : "space-y-3")}
          >
            {renderNodes(node.children, values, errors, setValue, t, headingLevel)}
          </div>
        );
      default:
        return null;
    }
  });
}

/** Drag range of the drawer resize handle, in pixels. */
const MIN_RESIZE_WIDTH = 320;
const MAX_RESIZE_WIDTH = 720;

/**
 * InlineEditablePanel — the free editable-panel primitive's renderer. A resizable
 * right-side drawer that renders an EditablePanelDescriptor's form (reusing the
 * FormField router + Zod schema builder), validates on save, and submits via the
 * provider. Renders nothing when the context is disabled or nothing is selected.
 *
 * Reads everything from useEditablePanel(); the free EditablePanelProvider fills
 * the context. Mount once inside the shell (a fixed overlay, so it does not need
 * to sit in any particular flex slot).
 */
export interface InlineEditablePanelProps {
  /**
   * Level of the first headings of the form: its sections, and the header
   * nodes outside a section (default 3). The panel is a dialog, and its title
   * is an h2, like the title of every other dialog.
   */
  headingLevel?: HeadingLevel;
}

export function InlineEditablePanel({
  headingLevel = 3,
}: InlineEditablePanelProps = {}): ReactElement | null {
  const { t } = useTranslation();
  const {
    enabled,
    isOpen,
    selectedId,
    descriptor,
    loading,
    saving: sending,
    submit,
    errors: refused,
    close,
    width,
    size,
  } = useEditablePanel();

  const [values, setValues] = useState<Values>(() =>
    descriptor?.values ? { ...descriptor.values } : {},
  );
  const [errors, setErrors] = useState<Record<string, string>>({});
  // Who is signed in is asked before the save, after the notice of a session that ended.
  const [asking, setAsking] = useState(false);
  const saving = sending || asking;

  // Re-seed the form whenever a new descriptor arrives (new selection) and at
  // each opening: what was given up does not come back with it. Done as
  // the "adjust state when a prop changes" render-time pattern (guarded by the
  // previous one stored in state) rather than an effect, so no cascading
  // render / set-state-in-effect.
  const [seededFrom, setSeededFrom] = useState({ descriptor, isOpen });
  if (descriptor !== seededFrom.descriptor || isOpen !== seededFrom.isOpen) {
    setSeededFrom({ descriptor, isOpen });
    setValues(descriptor?.values ? { ...descriptor.values } : {});
    setErrors({});
  }

  // A save that the server refused says why, next to the field when it has one.
  const [refusedShown, setRefusedShown] = useState<typeof refused>(undefined);
  if (refused !== refusedShown) {
    setRefusedShown(refused);
    setErrors(
      Object.fromEntries(
        Object.entries((refused ?? {}) as FormErrors).map(([key, err]) => [
          key,
          resolveFieldError(err, t),
        ]),
      ),
    );
  }
  const fieldKeys = new Set(extractFields(descriptor?.schema ?? []).map((field) => field.key));
  const otherErrors = Object.entries(errors).filter(([key]) => !fieldKeys.has(key));

  const unsaved = useUnsavedChanges(
    enabled &&
      isOpen &&
      descriptor !== null &&
      hasTyped(descriptor.schema, values, descriptor.values ?? {}),
  );
  const requestClose = () => unsaved.ask(close);

  // A size asked by the opening action prevails over the page drawer width.
  const baseWidth = drawerWidth(size, width);
  const baseWidthStyle = drawerWidthStyle(size, width);
  const panelRef = useRef<HTMLDivElement>(null);
  const [resizeWidth, setResizeWidth] = useState<number | null>(null);
  // A manual resize lasts only while the same panel stays open with the same
  // size: closing, opening another record or a new size drops it, so the size
  // of the next opening wins. Same render-time pattern as the re-seed above.
  const [resizedFor, setResizedFor] = useState({ selectedId, size });
  if (resizedFor.selectedId !== selectedId || resizedFor.size !== size) {
    setResizedFor({ selectedId, size });
    setResizeWidth(null);
  }
  const effectiveWidth = resizeWidth ?? baseWidth;
  // Rendered width: a manual resize in pixels, otherwise the size variable
  // (a host may override --drawer-width-*).
  const styleWidth = resizeWidth ?? baseWidthStyle;

  const setValue = useMemo(
    () => (key: string, value: unknown) => {
      setValues((prev) => ({ ...prev, [key]: value }));
      setErrors((prev) => {
        if (!prev[key]) return prev;
        const next = { ...prev };
        delete next[key];
        return next;
      });
    },
    [],
  );

  // Keyboard (middag-react#206): the panel takes the focus when it opens, Esc
  // closes it (not while saving, and not when Esc is meant for a menu or a
  // select open inside it), and the focus goes back to whatever opened it.
  const titleId = useId();
  const closeRef = useRef(requestClose);
  const savingRef = useRef(saving);
  useEffect(() => {
    closeRef.current = requestClose;
    savingRef.current = saving;
  });
  useEffect(() => {
    if (!enabled || !isOpen) return;
    const opener = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    panelRef.current?.focus();
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key !== "Escape" || event.defaultPrevented || savingRef.current) return;
      if (document.querySelector("[data-radix-popper-content-wrapper]")) return;
      closeRef.current();
    };
    document.addEventListener("keydown", onKeyDown);
    return () => {
      document.removeEventListener("keydown", onKeyDown);
      if (opener?.isConnected) opener.focus();
    };
  }, [enabled, isOpen]);

  if (!enabled || !isOpen) return null;

  const onResizeDown = (e: React.PointerEvent) => {
    e.preventDefault();
    const startX = e.clientX;
    // Start from the width on screen (it may come from a host override of the
    // size variable); without layout (tests), from the default width.
    const measured = panelRef.current?.getBoundingClientRect().width ?? 0;
    const startW =
      measured > 0
        ? measured
        : typeof effectiveWidth === "number"
          ? effectiveWidth
          : window.innerWidth;
    // The drag range reaches at least the opening width, so a large size
    // (xl, full) does not snap down to the default maximum on the first drag.
    const opened = Math.max(
      typeof baseWidth === "number" ? baseWidth : window.innerWidth,
      resizeWidth === null ? measured : 0,
    );
    const maxW = Math.max(MAX_RESIZE_WIDTH, opened);
    const move = (ev: PointerEvent) => {
      setResizeWidth(Math.min(maxW, Math.max(MIN_RESIZE_WIDTH, startW + (startX - ev.clientX))));
    };
    const up = () => {
      window.removeEventListener("pointermove", move);
      window.removeEventListener("pointerup", up);
    };
    window.addEventListener("pointermove", move);
    window.addEventListener("pointerup", up);
  };

  const onSave = () => {
    if (!descriptor) return;
    const zschema = buildFormSchema(descriptor.schema, values, t);
    const result = zschema.safeParse(values);
    if (!result.success) {
      const next: Record<string, string> = {};
      for (const issue of result.error.issues) {
        const key = String(issue.path[0] ?? "");
        if (key && !next[key]) next[key] = issue.message;
      }
      setErrors(next);
      return;
    }
    setAsking(true);
    unsaved.save(
      () => {
        setAsking(false);
        submit(result.data as Values);
      },
      () => setAsking(false),
    );
  };

  return (
    <>
      {/* design-tokens-ignore: the backdrop dims the page in black in both modes, like the ReUI overlay */}
      <div className="z-popover fixed inset-0 bg-black/40" onClick={requestClose} aria-hidden />
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        tabIndex={-1}
        className="bg-background z-modal shadow-overlay fixed top-0 right-0 bottom-0 flex flex-col overflow-hidden border-l"
        ref={panelRef}
        style={{ width: styleWidth }}
      >
        <div
          onPointerDown={onResizeDown}
          className="hover:bg-primary/30 z-sticky absolute top-0 bottom-0 left-0 w-1.5 cursor-col-resize"
          aria-hidden
        />

        {/* Header */}
        <div className="border-border/60 flex items-start gap-2 border-b px-4 pt-3 pb-3">
          <div className="min-w-0 flex-1">
            {descriptor?.subtitle && (
              <div className="text-muted-foreground type-code-block mb-0.5 font-medium">
                {descriptor.subtitle}
              </div>
            )}
            <TruncatedText
              as="h2"
              id={titleId}
              className="text-foreground type-heading-sm leading-snug"
            >
              {descriptor?.title ?? t("middag.ui.loading")}
            </TruncatedText>
          </div>
          <button
            type="button"
            onClick={requestClose}
            aria-label={t("middag.ui.editable_panel.close")}
            className="text-muted-foreground hover:text-foreground hover:bg-muted rounded-small p-1 transition-colors"
          >
            <span aria-hidden className="type-body leading-none">
              ✕
            </span>
          </button>
        </div>

        {/* Body */}
        <div className="min-h-0 flex-1 overflow-y-auto p-4">
          {loading || !descriptor ? (
            <div className="flex items-center justify-center p-8">
              <div className="border-primary rounded-round h-6 w-6 animate-spin border-2 border-t-transparent" />
            </div>
          ) : (
            <div className="space-y-4">
              {otherErrors.length > 0 && (
                <Alert variant="destructive">
                  <AlertTitle>{t("middag.ui.form.errors_title")}</AlertTitle>
                  <AlertDescription>
                    <ul className="list-disc ps-4">
                      {otherErrors.map(([key, message]) => (
                        <li key={key}>{message}</li>
                      ))}
                    </ul>
                  </AlertDescription>
                </Alert>
              )}
              {renderNodes(descriptor.schema, values, errors, setValue, t, headingLevel)}
            </div>
          )}
        </div>

        {/* Footer */}
        {descriptor && !loading && (
          <div className="flex justify-end gap-2 border-t p-3">
            <Button
              type="button"
              variant="outline"
              defaultSize="sm"
              onClick={requestClose}
              disabled={saving}
            >
              {descriptor.cancelLabel ?? t("middag.ui.cancel")}
            </Button>
            <Button type="button" defaultSize="sm" onClick={onSave} disabled={saving}>
              {descriptor.submitLabel ?? t("middag.ui.form.save")}
            </Button>
          </div>
        )}
      </div>
      <UnsavedChangesDialog unsaved={unsaved} />
    </>
  );
}
