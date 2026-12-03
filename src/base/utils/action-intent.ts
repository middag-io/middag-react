/**
 * Action intent is an open enum: a newer producer may send a value this
 * renderer does not know. An unknown intent is treated as destructive (the
 * safest reading), never as the neutral default, so a dangerous action is not
 * rendered as an ordinary one.
 */
const KNOWN_ACTION_INTENTS: ReadonlySet<string> = new Set([
  "primary",
  "secondary",
  "danger",
  "success",
  "warning",
  "info",
  "link",
  "ghost",
]);

/** True for `danger` and for any non-empty intent this renderer does not know. */
export function isDangerIntent(intent: string | undefined | null): boolean {
  if (!intent) return false;
  return intent === "danger" || !KNOWN_ACTION_INTENTS.has(intent);
}

/** Button variants an action intent maps to. */
export type IntentButtonVariant =
  | "default"
  | "outline"
  | "destructive"
  | "ghost"
  | "secondary"
  | "link";

const INTENT_BUTTON_VARIANT: Readonly<Record<string, IntentButtonVariant>> = {
  primary: "default",
  secondary: "outline",
  danger: "destructive",
  ghost: "ghost",
};

/**
 * Button variant for an action intent. A missing intent, or a known intent with
 * no dedicated variant (success, warning, info, link), gets `fallback`; an unknown
 * intent is styled as destructive (fail safe).
 */
export function buttonVariantForIntent(
  intent: string | undefined | null,
  fallback: IntentButtonVariant,
): IntentButtonVariant {
  if (!intent) return fallback;
  if (isDangerIntent(intent)) return "destructive";
  return INTENT_BUTTON_VARIANT[intent] ?? fallback;
}
