import { cleanup, render } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import "../setup";

import { FlashProvider } from "@/engine/providers/flash";

import { mockUsePage } from "../setup";

const { toast } = vi.hoisted(() => ({
  toast: { success: vi.fn(), error: vi.fn(), info: vi.fn(), warning: vi.fn() },
}));

vi.mock("sonner", () => ({ toast, Toaster: () => null }));

function mount(flash: Record<string, unknown> | undefined) {
  mockUsePage.mockReturnValue({ props: { flash }, url: "/" });
  return render(
    <FlashProvider>
      <div />
    </FlashProvider>,
  );
}

describe("FlashProvider", () => {
  beforeEach(() => vi.clearAllMocks());
  afterEach(() => cleanup());

  it("fires one toast per message of a level", () => {
    mount({ success: ["Saved", "Synced"] });

    expect(toast.success).toHaveBeenCalledTimes(2);
    expect(toast.success).toHaveBeenNthCalledWith(1, "Saved");
    expect(toast.success).toHaveBeenNthCalledWith(2, "Synced");
  });

  it("routes each level to its own toast kind", () => {
    mount({
      success: ["ok-1"],
      error: ["bad-1", "bad-2", "bad-3"],
      info: ["fyi"],
      warning: ["careful-1", "careful-2"],
    });

    expect(toast.success.mock.calls).toEqual([["ok-1"]]);
    expect(toast.error.mock.calls).toEqual([["bad-1"], ["bad-2"], ["bad-3"]]);
    expect(toast.info.mock.calls).toEqual([["fyi"]]);
    expect(toast.warning.mock.calls).toEqual([["careful-1"], ["careful-2"]]);
  });

  it("keeps the flash key error on the error toast after NotificationLevel renamed it to danger", () => {
    // SharedProps.flash follows the FlashBag shape ({ error: [...] }), not
    // NotificationLevel: the key stays `error` in the 2.0.0 contract.
    mount({ error: ["Failed"] });

    expect(toast.error.mock.calls).toEqual([["Failed"]]);
    expect(toast.info).not.toHaveBeenCalled();
  });

  it("fires nothing for an absent or empty flash", () => {
    mount({});
    mount(undefined);

    expect(toast.success).not.toHaveBeenCalled();
    expect(toast.error).not.toHaveBeenCalled();
    expect(toast.info).not.toHaveBeenCalled();
    expect(toast.warning).not.toHaveBeenCalled();
  });

  it("does not fire again when a re-render carries the same flash", () => {
    const view = mount({ error: ["Nope", "Still nope"] });
    view.rerender(
      <FlashProvider>
        <div />
      </FlashProvider>,
    );

    expect(toast.error).toHaveBeenCalledTimes(2);
  });

  it("ignores a level that is a bare string", () => {
    mount({ success: "Saved", error: ["Nope"] });

    expect(toast.success).not.toHaveBeenCalled();
    expect(toast.error.mock.calls).toEqual([["Nope"]]);
  });

  it("ignores a level that is an object without throwing", () => {
    expect(() => mount({ info: { message: "x" }, warning: ["Careful"] })).not.toThrow();

    expect(toast.info).not.toHaveBeenCalled();
    expect(toast.warning.mock.calls).toEqual([["Careful"]]);
  });

  it("skips non-string items inside a list", () => {
    mount({ success: ["Saved", 42, null, { a: 1 }, "Synced"] });

    expect(toast.success.mock.calls).toEqual([["Saved"], ["Synced"]]);
  });
});
