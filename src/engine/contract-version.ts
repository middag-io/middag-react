/**
 * Contract version guard — the client side of the contract version check.
 *
 * The server prefixes the Inertia version with the page contract version, so a
 * client on another contract normally never receives a page it cannot read:
 * the Inertia visit gets a 409 and the browser reloads the whole page. This is
 * the defence in depth for the cases the 409 does not cover (a first visit
 * served from a stale cache, a host that bypasses the version check): a
 * contract whose `version` this client does not know triggers one full reload,
 * so the browser fetches the current bundle. A second arrival of the same
 * unknown version (the bundle on the server is the stale part) does not reload
 * again, and the page renders the invalid-contract diagnostic instead of
 * looping.
 *
 * An integrity check, not a security boundary: the server validates every
 * action regardless of the client.
 */

import type { PageContract } from "@/contracts/page-contract";

/** The page contract version this client renders. Type-checked against the generated contract. */
export const CONTRACT_VERSION = "2" as const satisfies PageContract["version"];

const RELOAD_KEY = "middag.contract-version-reload";

/** Whether `version` is the contract version this client renders. */
export function isKnownContractVersion(version: unknown): boolean {
  return version === CONTRACT_VERSION;
}

function storage(): Storage | null {
  try {
    return typeof window === "undefined" ? null : window.sessionStorage;
  } catch {
    // Storage disabled (privacy mode, sandboxed frame): no guard, no reload.
    return null;
  }
}

/**
 * Whether a contract of `version` should reload the page: the version is a
 * string this client does not know, the guard can be stored, and this tab has not reloaded for that
 * version yet. Reads only; {@link applyContractVersion} does the writing.
 */
export function shouldReloadForContractVersion(version: unknown): boolean {
  // A missing or non-string version is a malformed contract, not another
  // contract version: no reload, the validation diagnostic renders.
  if (typeof version !== "string" || isKnownContractVersion(version)) return false;
  const store = storage();
  return store !== null && store.getItem(RELOAD_KEY) !== version;
}

/**
 * Apply the decision for a received contract: a known version clears the
 * guard; an unknown one that {@link shouldReloadForContractVersion} accepts is
 * recorded and the page reloads once. Returns whether it reloaded.
 */
export function applyContractVersion(
  version: unknown,
  reload: () => void = () => window.location.reload(),
): boolean {
  if (isKnownContractVersion(version)) {
    try {
      storage()?.removeItem(RELOAD_KEY);
    } catch {
      // Nothing to clear when storage refuses the write.
    }
    return false;
  }

  if (!shouldReloadForContractVersion(version)) return false;

  try {
    storage()?.setItem(RELOAD_KEY, version as string);
  } catch {
    // A full or read-only storage cannot hold the guard: no reload, so a
    // reload can never loop; the caller renders the diagnostic.
    return false;
  }
  reload();
  return true;
}
