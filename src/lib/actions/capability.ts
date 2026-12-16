/**
 * Capability gating of actions on the client.
 *
 * An action may carry an opaque `capability` token: the host sets it on an
 * action the current user may not run. The server is still what refuses the
 * request — this only keeps the user from being offered a button that would
 * come back rejected.
 *
 * A guest page ships no `auth`, so `can()` answers false for everything and a
 * gated action is hidden. That is the safe direction: the host asked for the
 * action to be gated, and nothing here can tell whether the guest qualifies.
 */

/** An action of any surface, narrowed to the one key this reads. */
interface Gated {
  capability?: string;
}

/** Keep the actions the user may run: every one without a token, and the ones they hold. */
export function allowedByCapability<T extends Gated>(
  actions: readonly T[] | undefined,
  can: (capability: string) => boolean,
): T[] {
  if (!actions) return [];
  return actions.filter((action) => !action.capability || can(action.capability));
}
