/**
 * FormPanelBlock — schema-driven form rendering with react-hook-form + Zod validation.
 *
 * Receives form schema from server, renders fields via FormField router,
 * validates client-side via Zod (generated from schema), and submits through the transport.
 *
 * Validation modes (meta.validation):
 *   - 'both' (default): client + server validation
 *   - 'client': client-only (no server error handling)
 *   - 'server': server-only (no Zod schema)
 *
 * Heavy deps (react-hook-form + zod) are isolated to this module so the engine
 * only loads them when a page actually renders a form_panel — see the lazy
 * wrapper in FormPanelBlock.lazy.tsx, which is what register-defaults registers.
 */

import {
  useCallback,
  useContext,
  useEffect,
  useId,
  useMemo,
  useRef,
  useState,
  type FocusEvent,
  type ReactElement,
} from "react";
import { useForm, useWatch } from "react-hook-form";
import type { FieldValues, Resolver, ResolverOptions } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { toast } from "sonner";

import { HiddenPart } from "@/base/context/HiddenPart";
import { buildFormSchema } from "@/base/form/form-schema-builder";
import {
  extractFields,
  isFieldFixed,
  isFieldRequired,
  isFieldVisible,
} from "@/base/form/form-utils";
import { FormField } from "@/base/form/FormField";
import { useUnsavedChanges } from "@/base/hooks/useUnsavedChanges";
import { EmptyPlaceholder } from "@/base/partials/EmptyPlaceholder";
import { FormSection } from "@/base/partials/FormSection";
import { LoadingButton } from "@/base/partials/LoadingButton";
import { UnsavedChangesDialog } from "@/base/partials/UnsavedChangesDialog";
import {
  HeadingLevelProvider,
  useHeadingLevel,
  type HeadingLevel,
} from "@/base/utils/heading-level";
import type { FormErrors, FormPanelBlockData, FormSchemaNode } from "@/contracts/block-data";
import { usePageLinks } from "@/engine/PageLinks";
import type { BlockProps } from "@/engine/registries";
import { renderLabel } from "@/i18n/render-label";
import { resolveFieldError } from "@/i18n/resolve-field-error";
import { useTranslation } from "@/i18n/useTranslation";
import { TEST_IDS } from "@/lib/test-ids";
import { router } from "@/lib/transport";
import { cn } from "@/lib/utils";
import { Alert, AlertDescription, AlertTitle } from "@/primitives/reui/alert";
import { Button } from "@/primitives/reui/button";
import { Separator } from "@/primitives/reui/separator";

/** Dynamic form values — keys are server-defined field keys, values are mixed types. */
type DynamicFormValues = Record<string, unknown>;

function defaultValueForField(
  field: ReturnType<typeof extractFields>[number],
  values: DynamicFormValues,
) {
  const existing = values[field.key];
  if (existing !== undefined && existing !== null) return existing;

  switch (field.component) {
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

function fieldValue(field: ReturnType<typeof extractFields>[number], values: DynamicFormValues) {
  if (Object.prototype.hasOwnProperty.call(values, field.key)) {
    return values[field.key];
  }
  return defaultValueForField(field, values);
}

// ── Schema renderer ──────────────────────────────────────────────────────────

function SchemaRenderer({
  nodes,
  values,
  errors,
  onChange,
  sourceValues,
}: {
  nodes: FormSchemaNode[];
  values: Record<string, unknown>;
  errors: Record<string, string>;
  onChange: (key: string, value: unknown) => void;
  sourceValues: Record<string, unknown>;
}): ReactElement {
  const Heading = `h${useHeadingLevel()}` as const;
  const { t } = useTranslation();
  return (
    <>
      {nodes.map((node, index) => {
        switch (node.kind) {
          case "field": {
            if (!isFieldVisible(node, values)) return null;
            return (
              <FormField
                key={node.key}
                field={node}
                value={fieldValue(node, values)}
                onChange={(val) => onChange(node.key, val)}
                error={errors[node.key]}
                sourceValues={sourceValues}
              />
            );
          }
          case "section":
            return (
              <FormSection
                key={node.id}
                id={node.id}
                title={renderLabel(node.label, t) || undefined}
                defaultCollapsed={node.defaultCollapsed}
                hasErrors={node.children.some((c) => c.kind === "field" && !!errors[c.key])}
                errorCount={
                  node.children.filter((c) => c.kind === "field" && !!errors[c.key]).length
                }
              >
                <SchemaRenderer
                  nodes={node.children}
                  values={values}
                  errors={errors}
                  onChange={onChange}
                  sourceValues={sourceValues}
                />
              </FormSection>
            );
          case "group":
            return (
              <div
                key={node.id}
                className={cn("grid gap-6", node.columns === 2 ? "md:grid-cols-2" : "grid-cols-1")}
              >
                <SchemaRenderer
                  nodes={node.children}
                  values={values}
                  errors={errors}
                  onChange={onChange}
                  sourceValues={sourceValues}
                />
              </div>
            );
          case "header":
            return (
              <div key={`header-${index}`} className="space-y-2">
                <Separator />
                <Heading className="text-foreground type-heading-sm">
                  {renderLabel(node.label, t)}
                </Heading>
              </div>
            );
          default:
            return null;
        }
      })}
    </>
  );
}

/** The field that has the focus, or that `element` is in. */
function fieldAt(element: Element | null): string | undefined {
  return element?.closest<HTMLElement>("[data-field]")?.dataset.field;
}

// ── FormPanelBlock ───────────────────────────────────────────────────────────

/** Whether a saved value is nothing that the person would miss. */
function isEmptyValue(value: unknown): boolean {
  return (
    value === null ||
    value === undefined ||
    value === "" ||
    value === false ||
    (Array.isArray(value) && value.length === 0)
  );
}

export interface FormPanelBlockProps extends BlockProps<FormPanelBlockData> {
  /**
   * Level of the first headings of the form: its sections, and the header
   * nodes outside a section. What is inside a section goes one level deeper.
   * By default it is computed from the position of the form on the page (2
   * right under the page title). Set it to choose another level.
   */
  headingLevel?: HeadingLevel;
}

/**
 * An upload percentage padded to three digits with figure spaces (U+2007, as
 * wide as a digit), so the Save button keeps its width from 5% to 100%.
 */
function formatPercent(value: number): string {
  return `${String(Math.round(value)).padStart(3, "\u2007")}%`;
}

export function FormPanelBlock({ block, headingLevel }: FormPanelBlockProps): ReactElement {
  const firstHeadingLevel = useHeadingLevel(headingLevel);
  const { t } = useTranslation();
  const { data } = block;
  const allFields = useMemo(() => extractFields(data.schema), [data.schema]);
  const hasFileField = useMemo(
    () => allFields.some((field) => field.component === "file"),
    [allFields],
  );
  // Authoritative set of keys that map to a rendered field. Server errors whose
  // key is NOT here (form-level "_", dotted/nested paths, unknown keys) are
  // surfaced in a form-level alert instead of being routed through RHF.
  const fieldKeys = useMemo(() => new Set(allFields.map((f) => f.key)), [allFields]);
  const validationMode = data.meta.validation ?? "both";
  const useClientValidation = validationMode !== "server";

  const defaultValues = useMemo(
    () => Object.fromEntries(allFields.map((f) => [f.key, defaultValueForField(f, data.values)])),
    [allFields, data.values],
  );

  // ── react-hook-form setup ──────────────────────────────────────────────

  // Schema ref holds the latest Zod schema. Updated when field visibility changes.
  // The resolver reads from this ref so it always validates against current state.
  const schemaRef = useRef(
    useClientValidation ? buildFormSchema(data.schema, defaultValues, t) : null,
  );

  const stableResolver: Resolver<DynamicFormValues> | undefined = useMemo(() => {
    if (!useClientValidation) return undefined;
    return async (
      values: DynamicFormValues,
      _context: unknown,
      options: ResolverOptions<FieldValues>,
    ) => {
      if (!schemaRef.current) return { values, errors: {} };
      return zodResolver(schemaRef.current)(values, _context, options);
    };
  }, [useClientValidation]);

  const form = useForm<DynamicFormValues>({
    defaultValues,
    mode: "onTouched",
    resolver: stableResolver,
  });

  const watchedValues = useWatch({ control: form.control });
  const currentValues: DynamicFormValues = (watchedValues as DynamicFormValues) ?? defaultValues;

  // Rebuild Zod schema when the conditional state of any field changes.
  // Visibility (visibleWhen/hiddenWhen) and required state (requiredWhen,
  // which is also suppressed by disabledWhen) both change the generated schema,
  // so the key must track both — not visibility alone.
  const schemaStateKey = allFields
    .map(
      (f) =>
        `${isFieldVisible(f, currentValues) ? "1" : "0"}${isFieldRequired(f, currentValues) ? "1" : "0"}`,
    )
    .join("");

  useEffect(() => {
    if (useClientValidation) {
      schemaRef.current = buildFormSchema(data.schema, currentValues, t);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps -- keyed on schemaStateKey, not currentValues
  }, [useClientValidation, data.schema, t, schemaStateKey]);

  // Upload progress (0-100) while a multipart submit is in flight; null otherwise.
  const [uploadProgress, setUploadProgress] = useState<number | null>(null);
  const savingText =
    uploadProgress !== null
      ? `${t("middag.ui.form.saving")} ${formatPercent(uploadProgress)}`
      : t("middag.ui.form.saving");
  // Non-field server errors captured at submit time (onError). Kept out
  // of RHF so dotted keys are not interpreted as nested paths and lost.
  const [submitFormErrors, setSubmitFormErrors] = useState<FormErrors>({});

  // What the form is compared with to know that something was typed.
  const savedValues = useRef<DynamicFormValues>(defaultValues);
  // The values of the save that is on its way, as they were when it was sent.
  const sentValues = useRef<DynamicFormValues | null>(null);
  // What came for a field while the cursor was in it.
  const postponed = useRef(new Map<string, unknown>());
  const formElement = useRef<HTMLFormElement>(null);
  // One more for each save that the server took.
  const [saves, setSaves] = useState(0);
  const refused = Object.keys(data.errors).length > 0;
  const { isDirty, isSubmitting, dirtyFields } = form.formState;

  /** Takes the values of the server, and keeps what is in the fields `kept`. */
  const takeServerValues = (kept: string[], base: DynamicFormValues) => {
    const typed = form.getValues();
    const keeps = kept.filter((key) => fieldKeys.has(key));
    form.reset(base, { keepErrors: keeps.length > 0 });
    savedValues.current = base;
    for (const key of keeps) form.setValue(key, typed[key], { shouldDirty: true });
    // reset() clears errors — re-apply any server errors that survive the reload.
    for (const [field, err] of Object.entries(data.errors)) {
      if (!fieldKeys.has(field)) continue; // non-field/dotted -> formLevelErrors
      form.setError(field, { type: "server", message: resolveFieldError(err, t) });
    }
  };

  // The server sent new values (a partial reload that normalizes data, a block
  // that updates by itself): the fields that the person changed keep what was
  // typed, and the others take the new value.
  //
  // Keyed on the serialized values: a new prop object with identical content
  // (common with a partial reload) produces the same key and changes nothing. The
  // first run is skipped because useForm already initialized with these defaults.
  const initialValuesKey = JSON.stringify(data.values);
  const isFirstValuesSync = useRef(true);
  useEffect(() => {
    if (isFirstValuesSync.current) {
      isFirstValuesSync.current = false;
      return;
    }
    const typed = Object.keys(dirtyFields);
    // A save that was refused sends back what was typed: it is still not saved.
    const unsettled = refused || sentValues.current !== null;
    const before = unsettled ? typed.map((key) => [key, savedValues.current[key]]) : [];
    const base = { ...defaultValues, ...Object.fromEntries(before) };
    // Nothing changes under the cursor, also before the person types: the value
    // waits until they leave the field.
    const editing = formElement.current?.contains(document.activeElement)
      ? fieldAt(document.activeElement)
      : undefined;
    postponed.current.clear();
    if (editing && !typed.includes(editing) && fieldKeys.has(editing)) {
      postponed.current.set(editing, base[editing]);
      base[editing] = savedValues.current[editing];
    }
    takeServerValues(typed, base);
    // eslint-disable-next-line react-hooks/exhaustive-deps -- keyed on initialValuesKey only
  }, [initialValuesKey]);

  const handleBlur = (event: FocusEvent<HTMLFormElement>) => {
    const left = fieldAt(event.target);
    if (!left || !postponed.current.has(left) || fieldAt(event.relatedTarget) === left) return;
    const value = postponed.current.get(left);
    postponed.current.delete(left);
    takeServerValues(Object.keys(dirtyFields), { ...savedValues.current, [left]: value });
  };

  /** The fields that the person changed after pressing the button. */
  const typedAfter = (sent: DynamicFormValues) => {
    const now = form.getValues();
    return Object.keys(now).filter((key) => !Object.is(now[key], sent[key]));
  };

  // The server took the save, and the browser goes to another page: only what
  // was sent stops being unsaved.
  const settleSent = useRef(() => {});
  useEffect(() => {
    settleSent.current = () => {
      const sent = sentValues.current;
      sentValues.current = null;
      if (sent) takeServerValues(typedAfter(sent), sent);
      // The ones on the screen are of a save before this one.
      form.clearErrors();
    };
  });

  // The server took the save: the form takes all its values, except what the
  // person typed after pressing the button.
  useEffect(() => {
    const sent = sentValues.current;
    sentValues.current = null;
    if (saves === 0 || refused || !sent) return;
    postponed.current.clear();
    takeServerValues(typedAfter(sent), defaultValues);
    // eslint-disable-next-line react-hooks/exhaustive-deps -- once for each save
  }, [saves]);

  // Sync server errors into react-hook-form (re-translated client-side).
  const serverErrorRef = JSON.stringify(data.errors);
  useEffect(() => {
    if (Object.keys(data.errors).length > 0) {
      for (const [field, err] of Object.entries(data.errors)) {
        if (!fieldKeys.has(field)) continue; // non-field/dotted -> formLevelErrors
        form.setError(field, { type: "server", message: resolveFieldError(err, t) });
      }
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [serverErrorRef]);

  const links = usePageLinks();
  const unsaved = useUnsavedChanges(isDirty);

  // The person may open another tab while the save is on its way, and the errors
  // are in the one that is hidden now: a notice says it, until they come back.
  const isHidden = useContext(HiddenPart);
  const hiddenNow = useRef(isHidden);
  const noticeId = useId();
  const isNoticeOpen = useRef(false);
  useEffect(() => {
    hiddenNow.current = isHidden;
    return () => {
      if (isNoticeOpen.current) toast.dismiss(noticeId);
      isNoticeOpen.current = false;
    };
  }, [isHidden, noticeId]);

  // ── Handlers ───────────────────────────────────────────────────────────

  const handleFieldChange = useCallback(
    (key: string, value: unknown) => {
      form.setValue(key, value, {
        shouldDirty: true,
        shouldValidate: form.formState.isSubmitted,
      });
      form.clearErrors(key);
    },
    [form],
  );

  const onSubmit = useCallback(
    (payload: DynamicFormValues) => {
      // Clear stale form-level errors from a previous attempt.
      setSubmitFormErrors({});

      // Filter to visible fields only
      const visibleFields = allFields.filter((f) => isFieldVisible(f, payload));
      // An optional field the user left empty is sent as null: the wire never
      // carries "" for "no value" (a required field keeps its value so the
      // server can reject it).
      const visiblePayload = Object.fromEntries(
        visibleFields.map((f) => {
          const value = payload[f.key];
          return [f.key, value === "" && !isFieldRequired(f, payload) ? null : value];
        }),
      );

      // Force multipart encoding when any value is a File so the transport streams
      // the upload (and onProgress reports real bytes-sent percentages).
      const hasFile = Object.values(visiblePayload).some(
        (v) => v instanceof File || (Array.isArray(v) && v.some((item) => item instanceof File)),
      );

      const method = data.method === "put" ? "put" : data.method === "patch" ? "patch" : "post";

      // react-hook-form's isSubmitting stays true only while the promise
      // returned by onSubmit is pending — router[method]() itself is
      // fire-and-forget, so without wrapping it in a promise resolved from
      // onFinish, isSubmitting flips back to false on the next microtask,
      // well before the actual request completes: the Save button's loading
      // state never visibly shows.
      sentValues.current = { ...form.getValues() };
      let taken = false;
      const send = (done: () => void) =>
        router[method](data.action, visiblePayload as Record<string, string>, {
          forceFormData: hasFile,
          onProgress: (event) => {
            if (event && typeof event.percentage === "number") {
              setUploadProgress(Math.round(event.percentage));
            }
          },
          onSuccess: () => {
            taken = true;
            setSaves((n) => n + 1);
          },
          onAccepted: () => unsaved.accepted(() => settleSent.current()),
          onError: (errors) => {
            if (hiddenNow.current) {
              const form = renderLabel(block.title, t) || t("middag.ui.form.default_title");
              const text = t("middag.ui.form.refused_hidden", { form });
              toast.error(text, { id: noticeId, duration: Infinity });
              isNoticeOpen.current = true;
            }
            // The transport types the errors as flat strings; the wire may carry rich
            // messages, which 'resolveFieldError' handles.
            const nonField: FormErrors = {};
            for (const [field, err] of Object.entries(errors as FormErrors)) {
              if (fieldKeys.has(field)) {
                form.setError(field, { type: "server", message: resolveFieldError(err, t) });
              } else {
                // Form-level / dotted / unknown keys: surface via the alert, not RHF.
                nonField[field] = err;
              }
            }
            if (Object.keys(nonField).length > 0) {
              setSubmitFormErrors((prev) => ({ ...prev, ...nonField }));
            }
          },
          onFinish: () => {
            setUploadProgress(null);
            // Refused, or lost on the way: nothing of it is saved.
            if (!taken) sentValues.current = null;
            done();
          },
        });
      return new Promise<void>((resolve) => unsaved.save(() => send(resolve), resolve));
    },
    [allFields, block.title, data, form, t, fieldKeys, noticeId, unsaved],
  );

  const handleCancel = useCallback(() => {
    const { cancelHref } = data.meta;
    unsaved.leave(() => {
      if (!links.open(cancelHref)) window.history.back();
    });
  }, [unsaved, data.meta, links]);

  // Derive errors from react-hook-form state for SchemaRenderer
  // react-hook-form writes in the same object, so a memo keyed on it is old.
  const displayErrors: Record<string, string> = {};
  for (const [key, err] of Object.entries(form.formState.errors)) {
    if (err?.message) displayErrors[key] = err.message as string;
  }

  // Form-level errors: any server error whose key is not a rendered field key
  // (the PHP "_" orphan key, dotted/nested paths, or unknown keys). Derived
  // straight from the wire prop + submit-time errors and deduped by key, so
  // dotted keys survive intact (never routed through RHF path interpretation).
  const formLevelErrors = useMemo(() => {
    const byKey = new Map<string, string>();
    const collect = (src: FormErrors) => {
      for (const [key, err] of Object.entries(src)) {
        if (fieldKeys.has(key)) continue;
        const message = resolveFieldError(err, t);
        if (message) byKey.set(key, message);
      }
    };
    collect(data.errors);
    collect(submitFormErrors);
    return Array.from(byKey, ([key, message]) => ({ key, message }));
  }, [data.errors, submitFormErrors, fieldKeys, t]);

  // What the record holds in a field that is hidden now. The server empties it
  // when the form says so, and only when it is saved.
  const emptied = allFields.filter(
    (f) =>
      !isFieldVisible(f, currentValues) &&
      !isFieldFixed(f) &&
      !isEmptyValue((data.values as DynamicFormValues)[f.key]),
  );

  // No visible fields
  const visibleFields = allFields.filter((f) => isFieldVisible(f, currentValues));
  if (visibleFields.length === 0 && data.schema.length === 0) {
    return (
      <EmptyPlaceholder
        variant="inline"
        title={t("middag.ui.form.no_fields")}
        headingLevel={firstHeadingLevel}
      />
    );
  }

  return (
    <>
      <form
        onSubmit={(event) => void form.handleSubmit(onSubmit)(event)}
        onBlur={handleBlur}
        ref={formElement}
        className="mx-auto max-w-[720px] space-y-6"
        noValidate
        aria-label={renderLabel(block.title, t) || t("middag.ui.form.default_title")}
      >
        {/* Form-level / non-field server errors (keys with no matching field) */}
        {formLevelErrors.length > 0 && (
          <Alert variant="destructive">
            <AlertTitle>{t("middag.ui.form.errors_title")}</AlertTitle>
            <AlertDescription>
              <ul className="list-disc ps-4">
                {formLevelErrors.map((e) => (
                  <li key={e.key}>{e.message}</li>
                ))}
              </ul>
            </AlertDescription>
          </Alert>
        )}

        <HeadingLevelProvider level={firstHeadingLevel}>
          <SchemaRenderer
            nodes={data.schema}
            values={currentValues}
            errors={displayErrors}
            onChange={handleFieldChange}
            sourceValues={currentValues}
          />
        </HeadingLevelProvider>

        {/* It is there from the start, so that a screen reader says what comes into it. */}
        {data.meta.clearsHiddenFields === true && (
          <div aria-live="polite">
            {emptied.length > 0 && (
              <Alert variant="warning">
                <AlertTitle>{t("middag.ui.form.emptied_title")}</AlertTitle>
                <AlertDescription>
                  <p>{t("middag.ui.form.emptied_text")}</p>
                  <ul className="list-disc ps-4">
                    {emptied.map((f) => (
                      <li key={f.key}>{renderLabel(f.props.label, t)}</li>
                    ))}
                  </ul>
                </AlertDescription>
              </Alert>
            )}
          </div>
        )}

        {/* Actions */}
        <div className="flex gap-3 pt-4">
          <LoadingButton
            type="submit"
            data-testid={TEST_IDS.formSubmit}
            loading={isSubmitting}
            loadingText={
              hasFileField ? (
                // A form that can upload reserves the width of "Saving 100%"
                // from the start, so the button does not grow when the
                // percentage appears. The reserve is invisible and hidden
                // from screen readers.
                <span className="inline-grid">
                  <span className="col-start-1 row-start-1">{savingText}</span>
                  <span aria-hidden="true" className="invisible col-start-1 row-start-1">
                    {`${t("middag.ui.form.saving")} ${formatPercent(100)}`}
                  </span>
                </span>
              ) : (
                savingText
              )
            }
          >
            {data.meta.submitLabel ?? t("middag.ui.form.save")}
          </LoadingButton>
          <Button type="button" variant="outline" onClick={handleCancel}>
            {data.meta.cancelLabel ?? t("middag.ui.cancel")}
          </Button>
        </div>
      </form>

      <UnsavedChangesDialog unsaved={unsaved} />
    </>
  );
}
