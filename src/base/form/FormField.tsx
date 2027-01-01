/**
 * FormField -- router component that renders the correct input based on field type.
 *
 * Receives a field descriptor and delegates to the matching field component.
 * Wraps each field in a consistent layout: label, help text, input, error message.
 */

import { lazy, Suspense, useId, useMemo, type ReactElement, type ReactNode } from "react";
import type { TFunction } from "i18next";

// DateField, DocumentField, PhoneField and RichTextField are lazy-loaded — see below
import { AutocompleteField } from "@/base/form/fields/AutocompleteField";
import { CheckboxField } from "@/base/form/fields/CheckboxField";
import { ColorField } from "@/base/form/fields/ColorField";
import { CurrencyField } from "@/base/form/fields/CurrencyField";
import { DurationField } from "@/base/form/fields/DurationField";
import { EntityPickerField } from "@/base/form/fields/EntityPickerField";
import { FileUploadField } from "@/base/form/fields/FileUploadField";
import { MultiSelectField } from "@/base/form/fields/MultiSelectField";
import { NativeSelectField } from "@/base/form/fields/NativeSelectField";
import { NumberFieldComponent } from "@/base/form/fields/NumberField";
import { OtpField } from "@/base/form/fields/OtpField";
import { PasswordField } from "@/base/form/fields/PasswordField";
import { RadioField } from "@/base/form/fields/RadioField";
import { RatingField } from "@/base/form/fields/RatingField";
import { SelectField } from "@/base/form/fields/SelectField";
import { SliderField } from "@/base/form/fields/SliderField";
import { SlugField } from "@/base/form/fields/SlugField";
import { StaticField } from "@/base/form/fields/StaticField";
import { SwitchField } from "@/base/form/fields/SwitchField";
import { TagsField } from "@/base/form/fields/TagsField";
import { TextareaField } from "@/base/form/fields/TextareaField";
import { TextField } from "@/base/form/fields/TextField";
import { TimeField } from "@/base/form/fields/TimeField";
import { isFieldDisabled, isFieldRequired } from "@/base/form/form-utils";
import { useHeadingLevel, type HeadingLevel } from "@/base/utils/heading-level";
import { renderLabel, translateOptions } from "@/i18n/render-label";
import { useTranslation } from "@/i18n/useTranslation";
import { fieldTestId } from "@/lib/test-ids";
import { Label } from "@/primitives/reui/label";
import { Skeleton } from "@/primitives/reui/skeleton";

import { resolveFieldComponent } from "./fields/field-registry";

/** Lazy-loaded PhoneField — libphonenumber-js (~40KB) loads only when a phone field renders. */
const LazyPhoneField = lazy(() =>
  import("@/base/form/fields/PhoneField").then((m) => ({ default: m.PhoneField })),
);

/** Lazy-loaded DateField — date-fns + react-day-picker (~115KB) load only when a date field renders. */
const LazyDateField = lazy(() =>
  import("@/base/form/fields/DateField").then((m) => ({ default: m.DateField })),
);

/** Lazy-loaded DocumentField — validator.js (~28KB) loads only when a document field renders. */
const LazyDocumentField = lazy(() =>
  import("@/base/form/fields/DocumentField").then((m) => ({ default: m.DocumentField })),
);

/** Lazy-loaded DateRangeField — date-fns + ReUI DateSelector loads only when a date_range field renders. */
const LazyDateRangeField = lazy(() =>
  import("@/base/form/fields/DateRangeField").then((m) => ({ default: m.DateRangeField })),
);

/** Lazy-loaded RichTextField — the Lexical editor loads only when a richtext field renders. */
const LazyRichTextField = lazy(() =>
  import("@/base/form/fields/RichTextField").then((m) => ({ default: m.RichTextField })),
);

function InputSkeleton() {
  return <Skeleton className="rounded-small h-9 w-full" />;
}

export interface FieldOption {
  value: string;
  label: string;
  /** False for the saved choice that may not be chosen any more. */
  allowed?: boolean;
}

/**
 * FieldDescriptor — type alias for the discriminated union FormFieldNode
 * used by FormField component. Narrow by `component` for type-specific props.
 */
export type FieldDescriptor = import("@/contracts/block-data").FormFieldNode;

type OptionFieldProps = import("@/contracts/generated").OptionFieldProps;

/** Duration props as the generated contract declares them. */
type DurationProps = Extract<FieldDescriptor, { component: "duration" }>["props"];

/** The texts of a field, already translated. */
interface FieldTexts {
  label: string;
  placeholder?: string;
  helpText?: string;
}

/**
 * The props of a field with every text translated, so that no input receives a
 * key. The options keep their identity between renders: inputs filter by them.
 */
function useTranslatedProps(field: FieldDescriptor, value: unknown, t: TFunction): AnyFieldProps {
  const props = useMemo(() => {
    const { options, ...props } = field.props as OptionFieldProps;
    return {
      ...props,
      label: renderLabel(props.label, t),
      placeholder: renderLabel(props.placeholder, t) || undefined,
      helpText: renderLabel(props.helpText, t) || undefined,
      ...(options ? { options: translateOptions(options, t) } : {}),
    };
  }, [field.props, t]);

  // Only the options that may not be chosen any more depend on the value.
  const { options } = props;
  const held = options
    ?.filter((option) => option.allowed === false && holds(value, option.value))
    .map((option) => option.value)
    .join("\n");
  return useMemo(() => {
    if (!options?.some((option) => option.allowed === false)) return props;
    const kept = new Set(held?.split("\n"));
    return {
      ...props,
      options: options
        .filter((option) => option.allowed !== false || kept.has(option.value))
        .map((option) =>
          option.allowed === false
            ? { ...option, label: t("middag.ui.form.option_not_allowed", { label: option.label }) }
            : option,
        ),
    };
  }, [props, options, held, t]);
}

/** Whether an option is the value of the field, or one of its values. */
function holds(value: unknown, option: string): boolean {
  return Array.isArray(value) ? value.map(String).includes(option) : String(value ?? "") === option;
}

/**
 * Flattened props union for internal use in renderField().
 * This is the union of ALL possible props across all field variants —
 * used only in the field switch where props are accessed after manual narrowing.
 * Consumer code should use the discriminated union for type-safe narrowing.
 */
type AnyFieldProps = Omit<
  import("@/contracts/block-data").FieldPropsBase,
  "label" | "placeholder" | "helpText"
> &
  FieldTexts &
  Partial<{
    units: NonNullable<DurationProps["units"]>;
    defaultUnit: NonNullable<DurationProps["defaultUnit"]>;
    options: FieldOption[];
    min: number;
    max: number;
    step: number;
    rows: number;
    accept: string;
    multiple: boolean;
    maxFiles: number;
    maxSize: number;
    documentType: string;
    documentScope: "person" | "company" | "any";
    documentMasks: Record<string, { pattern: string; maxLength: number; placeholder?: string }>;
    defaultCountry: string;
    fixedCountry: boolean;
    currency: string;
    currencyLocale: string;
    autocompleteHref: string;
    autocompleteMinChars: number;
    initialOption: { value: string; label: string; subtitle?: string; avatarUrl?: string };
    entityDisplayField: string;
    entitySubtitleField: string;
    entityAvatarField: string;
    sourceField: string;
    prefix: string;
    maxTags: number;
    maxRating: number;
    operator: string;
    maxLength: number;
    pattern: "digits" | "alphanumeric";
    groupSize: number;
  }>;

export interface FormFieldProps {
  field: FieldDescriptor;
  value: unknown;
  onChange: (value: unknown) => void;
  error?: string;
  sourceValues?: Record<string, unknown>;
  /**
   * Level of the heading a `header` field renders. By default it is computed
   * from the position of the field on the page (2 right under the page title,
   * one deeper inside each titled section, panel or dialog). Set it to choose
   * another level.
   */
  headingLevel?: HeadingLevel;
}

/**
 * Renders a header separator (non-interactive, no label wrapper).
 */
function HeaderField({ label, level }: { label: string; level?: HeadingLevel }): ReactElement {
  const Heading = `h${useHeadingLevel(level)}` as const;
  return (
    <div className="pt-4 pb-1">
      <Heading className="text-foreground type-heading-xs">{label}</Heading>
    </div>
  );
}

/**
 * Renders the input element for the hidden type.
 */
function HiddenField({ id, value }: { id: string; value: unknown }): ReactElement {
  return <input type="hidden" id={id} value={String(value ?? "")} />;
}

export function FormField({
  field,
  value,
  onChange,
  error,
  sourceValues = {},
  headingLevel,
}: FormFieldProps): ReactElement {
  const { t } = useTranslation();
  const generatedId = useId();
  const fieldId = `field-${field.key}-${generatedId}`;
  const errorId = `${fieldId}-error`;
  const labelId = `${fieldId}-label`;

  const { component } = field;
  const props = useTranslatedProps(field, value, t);

  // Header -- renders just a heading, no label/help/error wrapper.
  if (component === "header") {
    return <HeaderField label={props.label} level={headingLevel} />;
  }

  // Hidden -- renders a hidden input, no visible wrapper.
  if (component === "hidden") {
    return <HiddenField id={fieldId} value={value} />;
  }

  // Only ids of elements this component renders are handed to the input's
  // aria-describedby: the help text exists only when there is help text, and
  // the fields reference errorId only while `error` is set (rendered below).
  const helpTextId = props.helpText ? `${fieldId}-help` : undefined;

  // Resolve conditional state against the current sibling field values.
  // `sourceValues` carries the full form value map, so disabledWhen /
  // requiredWhen can be evaluated here.
  const effectiveDisabled = isFieldDisabled(field, sourceValues);
  const effectiveRequired = isFieldRequired(field, sourceValues);

  // For checkbox and switch, the label is rendered inline by the field itself.
  const isInlineLabel = component === "checkbox" || component === "switch";

  const fieldContent = renderField(
    component,
    fieldId,
    value,
    onChange,
    props,
    error,
    helpTextId,
    errorId,
    labelId,
    t,
    sourceValues,
    effectiveDisabled,
    effectiveRequired,
  );

  return (
    <div className="space-y-1.5" data-testid={fieldTestId(field.key)} data-field={field.key}>
      {/* Label */}
      {!isInlineLabel && (
        <Label id={labelId} htmlFor={fieldId}>
          {props.label}
          {effectiveRequired && (
            <>
              {/* The asterisk is visual only; screen readers hear the hidden
                  text instead, whatever the field's role supports. */}
              <span className="text-destructive ml-0.5" aria-hidden="true">
                *
              </span>
              <span className="sr-only">{` ${t("middag.ui.form.required_hint")}`}</span>
            </>
          )}
        </Label>
      )}

      {/* Help text */}
      {props.helpText && (
        <p id={helpTextId} className="text-muted-foreground type-body-sm">
          {props.helpText}
        </p>
      )}

      {/* Field component */}
      {fieldContent}

      {/* Error message */}
      {error && (
        <p id={errorId} className="text-destructive-text type-body-sm" aria-live="polite">
          {error}
        </p>
      )}
    </div>
  );
}

/**
 * Switches on component type and renders the correct field component.
 */
function renderField(
  component: string,
  id: string,
  value: unknown,
  onChange: (value: unknown) => void,
  props: AnyFieldProps,
  error: string | undefined,
  helpTextId: string | undefined,
  errorId: string,
  labelId: string,
  _t: TFunction,
  sourceValues: Record<string, unknown>,
  disabled: boolean,
  required: boolean,
): ReactNode {
  const common = {
    id,
    error,
    helpTextId,
    errorId,
    disabled,
    required,
  };

  switch (component) {
    case "text":
      return (
        <TextField
          {...common}
          type="text"
          value={value as string}
          onChange={onChange as (v: string) => void}
          placeholder={props.placeholder}
          readOnly={props.readOnly}
        />
      );

    case "email":
      return (
        <TextField
          {...common}
          type="email"
          value={value as string}
          onChange={onChange as (v: string) => void}
          placeholder={props.placeholder}
          readOnly={props.readOnly}
        />
      );

    case "url":
      return (
        <TextField
          {...common}
          type="url"
          value={value as string}
          onChange={onChange as (v: string) => void}
          placeholder={props.placeholder}
          readOnly={props.readOnly}
        />
      );

    case "textarea":
      return (
        <TextareaField
          {...common}
          value={value as string}
          onChange={onChange as (v: string) => void}
          placeholder={props.placeholder}
          rows={props.rows}
          readOnly={props.readOnly}
        />
      );

    case "password":
      return (
        <PasswordField
          {...common}
          value={value as string}
          onChange={onChange as (v: string) => void}
          placeholder={props.placeholder}
        />
      );

    case "otp":
      return (
        <OtpField
          {...common}
          value={value as string}
          onChange={onChange as (v: string) => void}
          maxLength={props.maxLength}
          pattern={props.pattern}
          groupSize={props.groupSize}
        />
      );

    case "select":
      return (
        <SelectField
          {...common}
          value={value as string}
          onChange={onChange as (v: string) => void}
          options={props.options ?? []}
          placeholder={props.placeholder}
        />
      );

    case "native_select":
      return (
        <NativeSelectField
          {...common}
          value={value as string}
          onChange={onChange as (v: string) => void}
          options={props.options ?? []}
          placeholder={props.placeholder}
        />
      );

    case "multiselect":
      return (
        <MultiSelectField
          {...common}
          labelId={labelId}
          value={value as string[]}
          onChange={onChange as (v: string[]) => void}
          options={props.options ?? []}
          placeholder={props.placeholder}
          variant={(props as { variant?: "auto" | "combobox" | "checkbox" }).variant}
        />
      );

    case "radio":
      return (
        <RadioField
          {...common}
          labelId={labelId}
          value={value as string}
          onChange={onChange as (v: string) => void}
          options={props.options ?? []}
        />
      );

    case "int":
      return (
        <NumberFieldComponent
          {...common}
          value={value as number | null}
          onChange={onChange as (v: number | null) => void}
          min={props.min}
          max={props.max}
          step={1}
        />
      );

    case "float":
      return (
        <NumberFieldComponent
          {...common}
          value={value as number | null}
          onChange={onChange as (v: number | null) => void}
          min={props.min}
          max={props.max}
          step={props.step ?? 0.1}
        />
      );

    case "slider":
      return (
        <SliderField
          {...common}
          labelId={labelId}
          value={value as number | number[] | null}
          onChange={onChange as (v: number | number[]) => void}
          min={props.min}
          max={props.max}
          step={props.step}
          multiple={props.multiple}
        />
      );

    case "checkbox":
      return (
        <CheckboxField
          {...common}
          value={value as boolean}
          onChange={onChange as (v: boolean) => void}
          label={props.label}
        />
      );

    case "switch":
      return (
        <SwitchField
          {...common}
          value={value as boolean}
          onChange={onChange as (v: boolean) => void}
          label={props.label}
        />
      );

    case "date":
      return (
        <Suspense fallback={<InputSkeleton />}>
          <LazyDateField
            {...common}
            mode="date"
            value={value as string}
            onChange={onChange as (v: string) => void}
            placeholder={props.placeholder}
            min={props.min}
            max={props.max}
            step={props.step}
          />
        </Suspense>
      );

    case "datetime":
      return (
        <Suspense fallback={<InputSkeleton />}>
          <LazyDateField
            {...common}
            mode="datetime"
            value={value as string}
            onChange={onChange as (v: string) => void}
            placeholder={props.placeholder}
            min={props.min}
            max={props.max}
            step={props.step}
          />
        </Suspense>
      );

    case "time":
      return (
        <TimeField
          {...common}
          value={value as string | null}
          onChange={onChange as (v: string) => void}
          placeholder={props.placeholder}
          readOnly={props.readOnly}
        />
      );

    case "duration":
      return (
        <DurationField
          {...common}
          labelId={labelId}
          value={value}
          onChange={onChange as (v: number | null) => void}
          units={props.units}
          defaultUnit={props.defaultUnit}
          placeholder={props.placeholder}
          readOnly={props.readOnly}
        />
      );

    case "richtext":
      return (
        <Suspense fallback={<InputSkeleton />}>
          <LazyRichTextField
            {...common}
            labelId={labelId}
            value={value}
            onChange={onChange as (v: string) => void}
            placeholder={props.placeholder}
            readOnly={props.readOnly}
          />
        </Suspense>
      );

    case "file":
      return (
        <FileUploadField
          {...common}
          value={value}
          onChange={onChange as (v: File[] | File | null) => void}
          accept={props.accept}
          multiple={props.multiple}
          maxFiles={props.maxFiles}
          maxSize={props.maxSize}
        />
      );

    case "entity_picker":
      return (
        <EntityPickerField
          {...common}
          value={value as string}
          onChange={onChange as (v: string) => void}
          options={
            props.options as
              | Array<{ value: string; label: string; subtitle?: string; avatarUrl?: string }>
              | undefined
          }
          autocompleteHref={props.autocompleteHref}
          autocompleteMinChars={props.autocompleteMinChars}
          initialOption={props.initialOption}
          entityAvatarField={props.entityAvatarField}
          entitySubtitleField={props.entitySubtitleField}
          placeholder={props.placeholder}
        />
      );

    case "autocomplete":
      return (
        <AutocompleteField
          {...common}
          value={value as string | null}
          onChange={onChange as (v: string) => void}
          options={props.options ?? []}
          placeholder={props.placeholder}
          readOnly={props.readOnly}
        />
      );

    case "static":
      return <StaticField id={id} value={value} />;

    case "phone":
      return (
        <Suspense fallback={<InputSkeleton />}>
          <LazyPhoneField
            {...common}
            value={value as string}
            onChange={onChange as (v: string) => void}
            placeholder={props.placeholder}
            defaultCountry={props.defaultCountry}
            fixedCountry={props.fixedCountry}
          />
        </Suspense>
      );

    case "document":
      return (
        <Suspense fallback={<InputSkeleton />}>
          <LazyDocumentField
            {...common}
            value={value as string}
            onChange={onChange as (v: string) => void}
            documentType={props.documentType}
            documentScope={props.documentScope}
            documentMasks={props.documentMasks}
            placeholder={props.placeholder}
          />
        </Suspense>
      );

    case "currency":
      return (
        <CurrencyField
          {...common}
          value={value as number | null}
          onChange={onChange as (v: number | null) => void}
          currency={props.currency}
          placeholder={props.placeholder}
          min={props.min}
          max={props.max}
        />
      );

    case "color":
      return (
        <ColorField
          {...common}
          value={value as string}
          onChange={onChange as (v: string) => void}
          placeholder={props.placeholder}
        />
      );

    case "slug":
      return (
        <SlugField
          {...common}
          value={value as string}
          onChange={onChange as (v: string) => void}
          sourceValue={
            props.sourceField !== undefined
              ? String(sourceValues[props.sourceField] ?? "")
              : undefined
          }
          prefix={props.prefix}
          placeholder={props.placeholder}
        />
      );

    case "tags":
      return (
        <TagsField
          {...common}
          value={value as string[]}
          onChange={onChange as (v: string[]) => void}
          placeholder={props.placeholder}
          maxTags={props.maxTags}
        />
      );

    case "date_range":
      return (
        <Suspense fallback={<InputSkeleton />}>
          <LazyDateRangeField
            {...common}
            labelId={labelId}
            value={value}
            onChange={onChange}
            operator={props.operator}
          />
        </Suspense>
      );

    case "rating":
      return (
        <RatingField
          {...common}
          labelId={labelId}
          value={value as number | null}
          onChange={onChange as (v: number) => void}
          maxRating={props.maxRating}
        />
      );

    default: {
      /**
       * A component this file has never heard of, resolved from the registry.
       *
       * `registerFieldComponent` has been public, and documented as the way to
       * add a field without editing this file, while nothing ever read the
       * registry back — registering one had no effect at all. This is where that
       * promise comes true.
       *
       * The lookup belongs *here* and not before the switch, even though earlier
       * would also let a consumer replace a built-in: `registerDefaultFields`
       * puts every shipped field in the same registry, and those expect their own
       * explicit props, which the cases above supply. Resolving from the registry
       * first would hand `select` a `fieldProps` bag instead of its `options` and
       * break every form in the library.
       *
       * A custom field gets the whole bag, per `FieldComponentProps` — this file
       * cannot know what a field it does not recognise needs.
       */
      const Registered = resolveFieldComponent(component);
      if (Registered) {
        return <Registered {...common} value={value} onChange={onChange} fieldProps={props} />;
      }
      return <p className="text-destructive type-body-sm">Unknown field component: {component}</p>;
    }
  }
}
