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
      { level: "danger", message: "Failed", dismissible: false, title: "Heads up", timeout: 8000 },
    ];

    renderHook(() => useContractNotifications(notifications));

    expect(toastMock.success).toHaveBeenCalledWith(
      "Saved",
      expect.objectContaining({ dismissible: true, closeButton: true }),
    );
    expect(toastMock.error).toHaveBeenCalledWith(
      "Heads up",
      expect.objectContaining({
        description: "Failed",
        duration: 8000,
        dismissible: false,
        closeButton: false,
      }),
    );
  });

  it("shows the danger level as the error toast", () => {
    renderHook(() =>
      useContractNotifications([{ level: "danger", message: "Failed", dismissible: true }]),
    );

    expect(toastMock.error).toHaveBeenCalledTimes(1);
    expect(toastMock.info).not.toHaveBeenCalled();
  });

  it("still shows the legacy error level (outside the contract) as the error toast", () => {
    renderHook(() =>
      useContractNotifications([{ level: "error", message: "Old", dismissible: true }]),
    );

    expect(toastMock.error).toHaveBeenCalledTimes(1);
    expect(toastMock.info).not.toHaveBeenCalled();
  });

  it("falls back to an info toast for a level named like an Object property", () => {
    renderHook(() =>
      useContractNotifications([{ level: "constructor", message: "Odd", dismissible: true }]),
    );

    expect(toastMock.info).toHaveBeenCalledTimes(1);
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

  it.each([
    ["javascript:alert(1)", undefined, false],
    ["mailto:office@example.org", undefined, false],
    ["mailto:office@example.org", { schemes: ["mailto" as const] }, true],
  ])("offers an action to %s, with %j declared: %s", (href, allowed, offered) => {
    const notification: Notification = {
      level: "info",
      message: "Hello",
      dismissible: true,
      action: { id: "open", label: "Open", intent: "primary", target: { kind: "link", href } },
    };
    renderHook(() => useContractNotifications([notification], "page", allowed));

    const [, options] = toastMock.info.mock.calls[0]!;
    expect(options.action?.label).toBe(offered ? "Open" : undefined);
  });

  it("does not repeat on a re-render with the same array", () => {
    const notifications: Notification[] = [{ level: "info", message: "Once", dismissible: true }];
    const { rerender } = renderHook(({ list }) => useContractNotifications(list), {
      initialProps: { list: notifications },
    });

    rerender({ list: notifications });

    expect(toastMock.info).toHaveBeenCalledTimes(1);
  });

  it("shows once per page when a partial reload sends the same content again", () => {
    const first: Notification[] = [{ level: "info", message: "Run sync", dismissible: true }];
    const { rerender } = renderHook(({ list, page }) => useContractNotifications(list, page), {
      initialProps: { list: first, page: "tickets.index" },
    });

    // A server-mode table reload: a new array, same content, same page.
    rerender({
      list: [{ level: "info", message: "Run sync", dismissible: true }],
      page: "tickets.index",
    });
    rerender({
      list: [{ level: "info", message: "Run sync", dismissible: true }],
      page: "tickets.index",
    });
    expect(toastMock.info).toHaveBeenCalledTimes(1);

    // Another page with the same notification shows it.
    rerender({
      list: [{ level: "info", message: "Run sync", dismissible: true }],
      page: "tickets.show",
    });
    expect(toastMock.info).toHaveBeenCalledTimes(2);

    // A changed notification on the same page shows it.
    rerender({
      list: [{ level: "info", message: "Sync done", dismissible: true }],
      page: "tickets.show",
    });
    expect(toastMock.info).toHaveBeenCalledTimes(3);

    // A response without notifications, then the same notification again.
    rerender({ list: [] as Notification[], page: "tickets.show" });
    rerender({
      list: [{ level: "info", message: "Sync done", dismissible: true }],
      page: "tickets.show",
    });
    expect(toastMock.info).toHaveBeenCalledTimes(4);
  });

  it("uses the title as the heading and the message as the description", () => {
    renderHook(() =>
      useContractNotifications([
        { level: "warning", message: "Disk is almost full", title: "Storage", dismissible: true },
      ]),
    );

    expect(toastMock.warning).toHaveBeenCalledWith(
      "Storage",
      expect.objectContaining({ description: "Disk is almost full" }),
    );
  });

  it("keeps the toast until dismissed for a timeout of 0 or less", () => {
    renderHook(() =>
      useContractNotifications([
        { level: "info", message: "Zero", dismissible: true, timeout: 0 },
        { level: "info", message: "Negative", dismissible: true, timeout: -5 },
      ]),
    );

    expect(toastMock.info).toHaveBeenNthCalledWith(
      1,
      "Zero",
      expect.objectContaining({ duration: Infinity }),
    );
    expect(toastMock.info).toHaveBeenNthCalledWith(
      2,
      "Negative",
      expect.objectContaining({ duration: Infinity }),
    );
  });

  it.each([
    "javascript:alert(1)",
    "//evil.example/path",
    "/\\evil.example/path",
    "\\\\evil.example/path",
    "/\t/evil.example/path",
    "/\n/evil.example/path",
    " //evil.example/path",
    "\u0000//evil.example/path",
    "java\tscript:alert(1)",
    "data:text/html,x",
  ])("drops an action whose link is %s", (href) => {
    renderHook(() =>
      useContractNotifications([
        {
          level: "info",
          message: "Unsafe",
          dismissible: true,
          action: {
            id: "x",
            label: "Open",
            intent: "primary",
            target: { kind: "link", href },
          },
        },
      ]),
    );

    expect(toastMock.info).toHaveBeenCalledWith(
      "Unsafe",
      expect.objectContaining({ action: undefined }),
    );
  });

  it.each(["/changes", "https://example.test/a", "changes/1", "?page=2"])(
    "keeps an action whose link is %s",
    (href) => {
      renderHook(() =>
        useContractNotifications([
          {
            level: "info",
            message: "Safe",
            dismissible: true,
            action: {
              id: "x",
              label: "Open",
              intent: "primary",
              target: { kind: "link", href },
            },
          },
        ]),
      );

      expect(toastMock.info).toHaveBeenCalledWith(
        "Safe",
        expect.objectContaining({ action: expect.objectContaining({ label: "Open" }) }),
      );
    },
  );

  it("does nothing without notifications", () => {
    renderHook(() => useContractNotifications(undefined));
    renderHook(() => useContractNotifications([]));

    expect(toastMock.info).not.toHaveBeenCalled();
  });
});
