import { act, cleanup, render, screen } from "@testing-library/react";
import { toast } from "sonner";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { tellNewVersion } from "@/engine/providers/new-version";
import { tellSentAway, whenSamePerson } from "@/engine/providers/session-notice";
import { setTransport, type Transport, type VisitOptions } from "@/lib/transport";
import { holdUnsaved } from "@/lib/unsaved";
import { Toaster } from "@/primitives/reui/sonner";

const MAYBE = /Your session may have ended/;
const ANA = { auth: { id: "1", name: "Ana" } };

describe("the notice of a session that may have ended", () => {
  let reloads: VisitOptions[];
  let release: () => void;

  beforeEach(() => {
    vi.useFakeTimers();
    vi.stubGlobal("matchMedia", () => ({
      matches: false,
      addEventListener: () => {},
      removeEventListener: () => {},
    }));
    reloads = [];
    setTransport({
      visit: () => {},
      reload: (options = {}) => {
        reloads.push(options);
        options.signal?.addEventListener("abort", () => {
          options.onCancel?.();
          options.onFinish?.();
        });
      },
      on: () => () => {},
    } satisfies Transport);
    release = holdUnsaved({ ask: () => {} });
    render(<Toaster />);
  });
  afterEach(async () => {
    window.history.replaceState({}, "", "/left");
    release();
    await act(() => vi.advanceTimersByTimeAsync(1000));
    window.history.replaceState({}, "", "/");
    toast.dismiss();
    cleanup();
    setTransport(null);
    vi.useRealTimers();
    vi.unstubAllGlobals();
  });
  const wait = (ms: number) => act(() => vi.advanceTimersByTimeAsync(ms));
  const tell = async (props: Record<string, unknown> = ANA) => {
    act(() => tellSentAway("http://localhost:3000/login", props));
    await wait(50);
  };

  it("sends at once while there is no notice", () => {
    const go = vi.fn();
    whenSamePerson(go);
    expect(go).toHaveBeenCalledTimes(1);
    expect(reloads).toEqual([]);
  });

  it("gives up a check with no answer, sends nothing and only offers to copy", async () => {
    await tell();
    const [go, stopped] = [vi.fn(), vi.fn()];
    whenSamePerson(go, stopped);
    await wait(14_000);
    expect(stopped).not.toHaveBeenCalled();
    await wait(2000);
    expect([go.mock.calls.length, stopped.mock.calls.length]).toEqual([0, 1]);
    expect(screen.getByText(MAYBE).textContent).not.toMatch(/Sign in again/);
    expect(screen.queryByText("Sign in in another tab")).toBeNull();
  });

  it("sends only the last one of two that wait for the same check", async () => {
    await tell();
    const [first, stopped, second] = [vi.fn(), vi.fn(), vi.fn()];
    whenSamePerson(first, stopped);
    whenSamePerson(second);
    expect(reloads).toHaveLength(1);
    expect(stopped).toHaveBeenCalledTimes(1);
    expect(reloads[0]!.mayShow!({ ...ANA, csrfToken: "new" })).toBe(true);
    reloads[0]!.onFinish!();
    await wait(600);
    expect([first.mock.calls.length, second.mock.calls.length]).toEqual([0, 1]);
  });

  it("does not open an address that is code", async () => {
    const open = vi.spyOn(window, "open").mockReturnValue(null);
    act(() => tellSentAway("javascript:alert(1)", ANA));
    await wait(50);
    act(() => screen.getByText("Sign in in another tab").click());
    expect(open).toHaveBeenCalledWith(window.location.href, "_blank", "noopener");
  });

  it("is on the screen together with the one of a new version", async () => {
    await tell();
    let forget = () => {};
    act(() => void (forget = tellNewVersion(() => {})));
    await wait(50);
    expect(screen.getByText(MAYBE)).toBeTruthy();
    expect(screen.getByText(/There is a new version of this page/)).toBeTruthy();
    act(() => forget());
  });
});
