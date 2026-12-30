/**
 * Contract version guard. A contract whose `version` this client does not know
 * reloads the page once per version (the browser then fetches the current
 * bundle); the same unknown version arriving again does not reload, so a stale
 * bundle on the server never loops. A known version clears the guard; a
 * missing or non-string version is a malformed contract and never reloads.
 */

import { afterEach, describe, expect, it, vi } from "vitest";

import {
  applyContractVersion,
  CONTRACT_VERSION,
  isKnownContractVersion,
  shouldReloadForContractVersion,
} from "@/engine/contract-version";
import { holdUnsaved } from "@/lib/unsaved";

describe("contract version guard", () => {
  afterEach(() => {
    window.sessionStorage.clear();
  });

  it("knows only the generated contract version", () => {
    expect(isKnownContractVersion(CONTRACT_VERSION)).toBe(true);
    expect(isKnownContractVersion("3")).toBe(false);
    expect(isKnownContractVersion(2)).toBe(false);
  });

  it("does not reload for the known version", () => {
    const reload = vi.fn();
    expect(shouldReloadForContractVersion(CONTRACT_VERSION)).toBe(false);
    expect(applyContractVersion(CONTRACT_VERSION, reload)).toBe(false);
    expect(reload).not.toHaveBeenCalled();
  });

  it("reloads once for an unknown version, then stops", () => {
    const reload = vi.fn();

    expect(shouldReloadForContractVersion("3")).toBe(true);
    expect(applyContractVersion("3", reload)).toBe(true);
    expect(reload).toHaveBeenCalledTimes(1);

    // After the reload the same unknown version comes back: no second reload.
    expect(shouldReloadForContractVersion("3")).toBe(false);
    expect(applyContractVersion("3", reload)).toBe(false);
    expect(reload).toHaveBeenCalledTimes(1);
  });

  it("does not reload while something is typed, and does it after", () => {
    const reload = vi.fn();
    const saved = holdUnsaved({ ask: () => {} });
    expect(applyContractVersion("3", reload)).toBe(false);
    expect(reload).not.toHaveBeenCalled();
    saved();
    expect(applyContractVersion("3", reload)).toBe(true);
  });

  it("reloads again for another unknown version", () => {
    const reload = vi.fn();
    applyContractVersion("3", reload);
    expect(applyContractVersion("4", reload)).toBe(true);
    expect(reload).toHaveBeenCalledTimes(2);
  });

  it("clears the guard when the known version arrives", () => {
    const reload = vi.fn();
    applyContractVersion("3", reload);
    applyContractVersion(CONTRACT_VERSION, reload);

    expect(shouldReloadForContractVersion("3")).toBe(true);
  });

  it("does not reload when storage refuses the guard", () => {
    const reload = vi.fn();
    const spy = vi.spyOn(Storage.prototype, "setItem").mockImplementation(() => {
      throw new DOMException("full", "QuotaExceededError");
    });

    expect(applyContractVersion("3", reload)).toBe(false);
    expect(reload).not.toHaveBeenCalled();
    spy.mockRestore();
  });

  it("never reloads for a missing or non-string version", () => {
    const reload = vi.fn();
    for (const version of [undefined, null, 2, {}]) {
      expect(shouldReloadForContractVersion(version)).toBe(false);
      expect(applyContractVersion(version, reload)).toBe(false);
    }
    expect(reload).not.toHaveBeenCalled();
  });
});
