/**
 * page.notifications: the Community client shows each notification of a page
 * contract as a Sonner toast, the same toast the flash messages use. The level
 * picks the toast kind, the message and title are rendered as labels, the
 * timeout (ms) and dismissible flag are passed through, and a link action
 * becomes the toast action. The toasts fire once per contract.
 */

import { renderHook } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";

import "../setup";

import type { Notification } from "@/contracts/generated";
import { useContractNotifications } from "@/engine/providers/contract-notifications";

const toastMock = vi.hoisted(() => ({
  success: vi.fn(),
  error: vi.fn(),
  info: vi.fn(),
  warning: vi.fn(),
}));

vi.mock("sonner", () => ({ toast: toastMock, Toaster: () => null }));

describe("useContractNotifications", () => {
  beforeEach(() => {
    for (const fn of Object.values(toastMock)) fn.mockClear();
  });

  it("shows each notification with the toast of its level", () => {
    const notifications: Notification[] = [
      { level: "success", message: "Saved", dismissible: true },
      { level: "error", message: "Failed", dismissible: false, title: "Heads up", timeout: 8000 },
    ];

    renderHook(() => useContractNotifications(notifications));

    expect(toastMock.success).toHaveBeenCalledWith(
      "Saved",
      expect.objectContaining({ dismissible: true, closeButton: true }),
    );
    expect(toastMock.error).toHaveBeenCalledWith(
      "Failed",
      expect.objectContaining({
        description: "Heads up",
        duration: 8000,
        dismissible: false,
        closeButton: false,
      }),
    );
  });

  it("falls back to an info toast for a level it does not know", () => {
    renderHook(() =>
      useContractNotifications([{ level: "custom", message: "Hello", dismissible: true }]),
    );

    expect(toastMock.info).toHaveBeenCalledTimes(1);
  });

  it("turns a link action into the toast action", () => {
    renderHook(() =>
      useContractNotifications([
        {
          level: "info",
          message: "New version",
          dismissible: true,
          action: {
            id: "open",
            label: "Open",
            intent: "primary",
            target: { kind: "link", href: "/changes" },
          },
        },
      ]),
    );

    expect(toastMock.info).toHaveBeenCalledWith(
      "New version",
      expect.objectContaining({ action: expect.objectContaining({ label: "Open" }) }),
    );
  });

  it("does not fire again for the same notifications", () => {
    const notifications: Notification[] = [{ level: "info", message: "Once", dismissible: true }];
    const { rerender } = renderHook(({ list }) => useContractNotifications(list), {
      initialProps: { list: notifications },
    });

    rerender({ list: [...notifications] });

    expect(toastMock.info).toHaveBeenCalledTimes(1);
  });

  it("does nothing without notifications", () => {
    renderHook(() => useContractNotifications(undefined));
    renderHook(() => useContractNotifications([]));

    expect(toastMock.info).not.toHaveBeenCalled();
  });
});
