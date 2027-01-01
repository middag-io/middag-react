/** What React needs from the transport port: the page, links, and parts that load later. */

import {
  createContext,
  forwardRef,
  useCallback,
  useContext,
  useEffect,
  useRef,
  useState,
  type AnchorHTMLAttributes,
  type Dispatch,
  type MouseEvent,
  type ReactNode,
  type SetStateAction,
} from "react";

import {
  getTransport,
  isForBrowser,
  isOwnAddress,
  pageShown,
  setTransport,
  type Transport,
  type TransportPage,
} from "@/lib/transport";

const PageContext = createContext<TransportPage | null>(null);

export interface TransportProviderProps {
  transport: Transport;
  /** The page on the screen: a new object for each answer of the server. */
  page: TransportPage;
  children: ReactNode;
}

export function TransportProvider({ transport, page, children }: TransportProviderProps) {
  // Before the children render, and not in an effect: the effect of a child runs first.
  setTransport(transport);
  // The effects of the children ran before: each one has the new props by now.
  useEffect(pageShown);
  return <PageContext.Provider value={page}>{children}</PageContext.Provider>;
}

/** The props the server sent for the page, and its address. */
// eslint-disable-next-line react-refresh/only-export-components
export function usePage<P extends object = Record<string, unknown>>(): { props: P; url: string } {
  const page = useContext(PageContext);
  if (!page) {
    throw new Error(
      "[@middag-io/react] No page. Wrap the app in <InertiaProvider> of @middag-io/react-inertia, or in <TransportProvider>.",
    );
  }
  return page as { props: P; url: string };
}

/** The same for a component that also works alone, out of an app. */
// eslint-disable-next-line react-refresh/only-export-components
export function usePageOrNull(): { props: Record<string, unknown>; url: string } | null {
  return useContext(PageContext);
}

/** A click the browser would follow in this tab: the only one a link takes for itself. */
function isPlainClick(event: MouseEvent<HTMLAnchorElement>): boolean {
  const { target } = event.currentTarget;
  return !(
    event.defaultPrevented ||
    event.button !== 0 ||
    event.metaKey ||
    event.ctrlKey ||
    event.shiftKey ||
    event.altKey ||
    (target !== "" && target !== "_self")
  );
}

/** The pointer rests this long on a link before its page is loaded. */
const HOVER_MS = 75;

export interface LinkProps extends AnchorHTMLAttributes<HTMLAnchorElement> {
  href: string;
  /** Loads the page when the pointer rests on the link. */
  prefetch?: "hover";
}

/** A link that opens the page without leaving the app. The browser opens one of another site. */
export const Link = forwardRef<HTMLAnchorElement, LinkProps>(function Link(
  { href, prefetch, onClick, onMouseEnter, onMouseLeave, children, ...rest },
  ref,
) {
  const resting = useRef<ReturnType<typeof setTimeout>>(undefined);
  useEffect(() => () => clearTimeout(resting.current), []);

  return (
    <a
      {...rest}
      ref={ref}
      href={href}
      onMouseEnter={(event) => {
        onMouseEnter?.(event);
        if (prefetch && isOwnAddress(href)) {
          resting.current = setTimeout(() => getTransport().prefetch?.(href), HOVER_MS);
        }
      }}
      onMouseLeave={(event) => {
        onMouseLeave?.(event);
        clearTimeout(resting.current);
      }}
      onClick={(event) => {
        onClick?.(event);
        if (!isPlainClick(event)) return;
        const own = isOwnAddress(href);
        if (!own && isForBrowser(href)) return;
        event.preventDefault();
        clearTimeout(resting.current);
        if (!own) return;
        getTransport().visit(href);
      }}
    >
      {children}
    </a>
  );
});

/** `useState` whose value comes back with the history entry, when the connector keeps it. */
// eslint-disable-next-line react-refresh/only-export-components
export function useHistoryState<T>(initial: T, key: string): [T, Dispatch<SetStateAction<T>>] {
  const [value, setValue] = useState<T>(() => {
    const kept = getTransport().restore?.(key);
    return kept === undefined ? initial : (kept as T);
  });
  useEffect(() => {
    getTransport().remember?.(key, value);
  }, [key, value]);
  return [value, setValue];
}

const namesOf = (data: string | string[]) => (Array.isArray(data) ? data : [data]);

function useArrived(data: string | string[]): boolean {
  const { props } = usePage();
  return namesOf(data).every((name) => props[name] !== undefined);
}

export interface DeferredProps {
  /** The page props that arrive after the page. */
  data: string | string[];
  fallback?: ReactNode;
  children: ReactNode;
}

/** Waits for props that the connector loads by itself right after the page. */
export function Deferred({ data, fallback, children }: DeferredProps) {
  return <>{useArrived(data) ? children : fallback}</>;
}

export interface WhenVisibleProps extends DeferredProps {
  /** How far from the screen the part starts to load, in pixels. */
  buffer?: number;
}

/** Asks for its props when it comes near the screen, and again when it comes back after a failure. */
export function WhenVisible({ data, buffer = 0, fallback, children }: WhenVisibleProps) {
  const arrived = useArrived(data);
  const asking = useRef(false);
  const names = namesOf(data).join(",");
  const watch = useCallback(
    (element: HTMLDivElement | null) => {
      if (!element) return undefined;
      const observer = new IntersectionObserver(
        (entries) => {
          if (asking.current || !entries.some((entry) => entry.isIntersecting)) return;
          asking.current = true;
          getTransport().reload({
            only: names.split(","),
            preserveErrors: true,
            onFinish: () => {
              asking.current = false;
            },
          });
        },
        { rootMargin: `${buffer}px` },
      );
      observer.observe(element);
      return () => observer.disconnect();
    },
    [buffer, names],
  );

  return arrived ? <>{children}</> : <div ref={watch}>{fallback}</div>;
}
