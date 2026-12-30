import type { ReactNode } from "react";
import { act, cleanup, fireEvent, render, renderHook, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import type { Transport, VisitOptions } from "@/lib/transport";
import {
  Deferred,
  Link,
  TransportProvider,
  useHistoryState,
  usePage,
  WhenVisible,
} from "@/lib/transport-react";

const visit = vi.fn();
const reload = vi.fn<(options?: VisitOptions) => void>();
const prefetch = vi.fn();
const remember = vi.fn();
const restore = vi.fn();
const transport: Transport = { visit, reload, on: () => () => {}, prefetch, remember, restore };

function Page({ props = {}, children }: { props?: Record<string, unknown>; children: ReactNode }) {
  return (
    <TransportProvider transport={transport} page={{ props, url: "/here" }}>
      {children}
    </TransportProvider>
  );
}

beforeEach(() => {
  vi.resetAllMocks();
});
afterEach(cleanup);

describe("Link", () => {
  const click = (init: MouseEventInit = {}, more: Record<string, unknown> = {}) => {
    const { unmount } = render(
      <Page>
        <Link href="/there" {...more}>
          Go
        </Link>
      </Page>,
    );
    // `false` when the link took the click for itself.
    const followed = fireEvent.click(screen.getByRole("link"), init);
    unmount();
    return followed;
  };

  it("opens the page through the transport", () => {
    expect(click()).toBe(false);
    expect(visit).toHaveBeenCalledExactlyOnceWith("/there");
  });

  it.each([
    ["ctrl", { ctrlKey: true }, {}],
    ["cmd", { metaKey: true }, {}],
    ["shift", { shiftKey: true }, {}],
    ["alt", { altKey: true }, {}],
    ["another button", { button: 1 }, {}],
    ["another tab", {}, { target: "_blank" }],
  ])("leaves the click with %s to the browser", (_name, init, more) => {
    expect(click(init, more)).toBe(true);
    expect(visit).not.toHaveBeenCalled();
  });

  it.each([["https://other.example/x"], ["//other.example/x"], ["mailto:a@b.example"]])(
    "leaves %s to the browser",
    (href) => {
      expect(click({}, { href })).toBe(true);
      expect(visit).not.toHaveBeenCalled();
    },
  );

  it.each([["data:text/html,x"], ["https://"]])("does not open %s", (href) => {
    expect(click({}, { href })).toBe(false);
    expect(visit).not.toHaveBeenCalled();
  });

  it("does nothing when the caller stopped the click", () => {
    click({}, { onClick: (event: Event) => event.preventDefault() });
    expect(visit).not.toHaveBeenCalled();
  });

  it("loads the page before the click only when the pointer rests on it", () => {
    vi.useFakeTimers();
    render(
      <Page>
        <Link href="/a" prefetch="hover">
          A
        </Link>
        <Link href="/b">B</Link>
        <Link href="https://other.example/c" prefetch="hover">
          C
        </Link>
      </Page>,
    );
    const [a, b, c] = screen.getAllByRole("link");
    fireEvent.mouseEnter(c!);
    fireEvent.mouseEnter(a!);
    fireEvent.mouseLeave(a!);
    fireEvent.mouseEnter(b!);
    vi.advanceTimersByTime(500);
    expect(prefetch).not.toHaveBeenCalled();

    fireEvent.mouseEnter(a!);
    vi.advanceTimersByTime(500);
    expect(prefetch).toHaveBeenCalledExactlyOnceWith("/a");
    vi.useRealTimers();
  });
});

describe("usePage", () => {
  it("gives the page, and says what is missing without one", () => {
    const { result } = renderHook(() => usePage(), {
      wrapper: ({ children }) => <Page props={{ a: 1 }}>{children}</Page>,
    });
    expect(result.current).toEqual({ props: { a: 1 }, url: "/here" });

    vi.spyOn(console, "error").mockImplementation(() => {});
    expect(() => renderHook(() => usePage())).toThrow(/InertiaProvider/);
  });
});

describe("useHistoryState", () => {
  it("starts from what the history entry has, also when that is false, and keeps each change", () => {
    restore.mockReturnValue(false);
    const { result } = renderHook(() => useHistoryState(true, "k"), { wrapper: Page });
    expect(result.current[0]).toBe(false);
    act(() => result.current[1](true));
    expect(remember).toHaveBeenLastCalledWith("k", true);
  });

  it("starts from the initial value when the entry has none", () => {
    const { result } = renderHook(() => useHistoryState("a", "k"), { wrapper: Page });
    expect(result.current[0]).toBe("a");
  });
});

describe("Deferred", () => {
  it("waits for every prop", () => {
    const tree = (props: Record<string, unknown>) => (
      <Page props={props}>
        <Deferred data={["a", "b"]} fallback="waiting">
          here
        </Deferred>
      </Page>
    );
    const { rerender } = render(tree({ a: 1 }));
    expect(screen.getByText("waiting")).toBeVisible();
    rerender(tree({ a: 1, b: null }));
    expect(screen.getByText("here")).toBeVisible();
    expect(reload).not.toHaveBeenCalled();
  });
});

describe("WhenVisible", () => {
  let see: () => void;
  let options: IntersectionObserverInit | undefined;

  beforeEach(() => {
    vi.stubGlobal(
      "IntersectionObserver",
      class {
        constructor(tell: IntersectionObserverCallback, given?: IntersectionObserverInit) {
          options = given;
          see = () => tell([{ isIntersecting: true } as never], this as never);
        }
        observe() {}
        disconnect() {}
      },
    );
  });
  afterEach(() => vi.unstubAllGlobals());

  const tree = (props: Record<string, unknown>) => (
    <Page props={props}>
      <WhenVisible data="part" buffer={40} fallback="waiting">
        here
      </WhenVisible>
    </Page>
  );

  it("asks once for its prop, again after a failure, and never with it there", () => {
    const { rerender } = render(tree({}));
    expect(options?.rootMargin).toBe("40px");
    expect(reload).not.toHaveBeenCalled();

    see();
    see();
    expect(reload).toHaveBeenCalledTimes(1);
    expect(reload.mock.calls[0]?.[0]).toMatchObject({ only: ["part"], preserveErrors: true });

    reload.mock.calls[0]?.[0]?.onFinish?.();
    see();
    expect(reload).toHaveBeenCalledTimes(2);

    rerender(tree({ part: 1 }));
    expect(screen.getByText("here")).toBeVisible();
  });
});
