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
  secondary: "secondary",
  danger: "destructive",
  ghost: "ghost",
  link: "link",
  // Solid buttons painted with the role colors of the active theme: the
  // variant gives the shape, `data-intent` the color (component-decisions.css).
  success: "default",
  warning: "default",
  info: "default",
};

/** Intents whose button is painted with a role color of the active theme. */
export type IntentButtonTone = "success" | "warning" | "info";

const TONE_INTENTS: ReadonlySet<string> = new Set<IntentButtonTone>(["success", "warning", "info"]);

/**
 * Button variant for an action intent. A missing intent gets `fallback`; an
 * unknown intent is styled as destructive (fail safe). success, warning and
 * info return `default` and need `data-intent` for their color: use
 * {@link buttonPropsForIntent} to get both.
 */
export function buttonVariantForIntent(
  intent: string | undefined | null,
  fallback: IntentButtonVariant,
): IntentButtonVariant {
  if (!intent) return fallback;
  if (isDangerIntent(intent)) return "destructive";
  return INTENT_BUTTON_VARIANT[intent] ?? fallback;
}

/** Button props for an action intent: the variant, plus `data-intent` for the role-colored ones. */
export function buttonPropsForIntent(
  intent: string | undefined | null,
  fallback: IntentButtonVariant,
): { variant: IntentButtonVariant; "data-intent"?: IntentButtonTone } {
  const variant = buttonVariantForIntent(intent, fallback);
  return intent && TONE_INTENTS.has(intent)
    ? { variant, "data-intent": intent as IntentButtonTone }
    : { variant };
}
