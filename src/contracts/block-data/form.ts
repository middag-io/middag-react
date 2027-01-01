/**
 * Form panel types — schema-driven form field definitions.
 *
 * The form field union, the field-props hierarchy and the schema-node wrappers
 * (field, section, group, header) are GENERATED from middag-php-ui — the
 * canonical wire contract (PHP value objects → JSON Schema → these types). This
 * module re-exports them under the stable public names. The type of one kind of
 * field is an `Extract` of `FormFieldNode`.
 *
 * Only the FormPanelBlockData envelope stays hand-authored. The validation
 * error shapes ('FieldMessage', 'FieldError', 'FormErrors', 'FormErrorBags')
 * are generated too: a field error is a plain string, a rich message
 * ({message, key, domain, params}) or a list mixing both.
 */

import type {
  FieldMessage,
  FormComponent,
  FormErrorBags,
  FormSchemaNode,
  FieldError as WireFieldError,
  FormErrors as WireFormErrors,
} from "@/contracts/generated";

// ── Generated contract types (re-exported under the stable public names) ──────

export type {
  FieldPropsBase,
  FormFieldNode,
  FormGroupNode,
  FormHeaderNode,
  FormSchemaNode,
  FormSectionNode,
  OptionFieldProps,
} from "@/contracts/generated";

/** The full catalog of renderable form field components. */
export type FormFieldType = FormComponent;

// ── Form panel block data ─────────────────────────────────────────────────────

/**
 * A rich server validation message: `message` is the server-resolved
 * (default-locale) string; key/domain/params are the machine channel for
 * client-side re-translation ('resolveFieldError').
 */
export type FieldError = FieldMessage;

/** What the server sends for one field: a string, a rich message or a list of both. */
export type FormErrorValue = WireFieldError;

/** Server validation errors keyed by field key. */
export type FormErrors = WireFormErrors;

export type { FieldMessage, FormErrorBags };

/** HTTP method the form submits with. */
export type FormMethod = "post" | "put" | "patch";

/** Client/server validation strategy for the form panel. */
export type FormValidationMode = "client" | "server" | "both";

/**
 * FormPanelBlockData — schema-driven form block payload.
 *
 * The backend sends a form schema (FormSchemaNode tree), initial values, server
 * errors and submission metadata. FormPanelBlock renders the schema via FormField,
 * validates client-side (Zod, additive to server validation) and submits through the transport.
 */
export interface FormPanelBlockData {
  /** Submission endpoint URL. */
  action: string;
  /** HTTP method (post | put | patch). */
  method: FormMethod;
  /** Form schema tree — fields, sections, groups, headers. */
  schema: FormSchemaNode[];
  /** Initial field values, keyed by field key. */
  values: Record<string, unknown>;
  /** Server validation errors, keyed by field key. */
  errors: FormErrors;
  /** Submission UX metadata. */
  meta: {
    submitLabel?: string;
    cancelLabel?: string;
    cancelHref?: string;
    multiStep?: boolean;
    validation?: FormValidationMode;
    /** Saving empties what the record holds in the fields that the conditions hide. */
    clearsHiddenFields?: boolean;
  };
}
