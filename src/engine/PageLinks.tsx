/** The links of a page: what they may open, for every block and shell under it. */

import {
  createContext,
  forwardRef,
  useContext,
  useMemo,
  type AnchorHTMLAttributes,
  type ReactElement,
  type ReactNode,
} from "react";

import type { AllowedLinks } from "@/contracts/generated";
import type { PageContract } from "@/contracts/page-contract";
import { openLink, placeOf, type LinkPlace, type OpenLinkOptions } from "@/lib/links";
import { Link, usePageOrNull } from "@/lib/transport-react";

/** Null outside of a page: a shell that stays between pages is around them. */
const AllowedLinksContext = createContext<{ allowed: AllowedLinks | undefined } | null>(null);

export function PageLinksProvider({
  allowed,
  children,
}: {
  allowed: AllowedLinks | undefined;
  children: ReactNode;
}): ReactElement {
  const value = useMemo(() => ({ allowed }), [allowed]);
  return <AllowedLinksContext.Provider value={value}>{children}</AllowedLinksContext.Provider>;
}

export interface PageLinks {
  /** Where an address opens, or null when the page does not allow it. */
  placeOf: (href: string | null | undefined) => LinkPlace | null;
  /** Opens an address. False when the page does not allow it, and nothing happens. */
  open: (href: string | null | undefined, options?: OpenLinkOptions) => boolean;
}

/**
 * What the links of this page may open. A shell around the pages takes it from
 * the contract on the screen. Without one, only `https:` and the site itself.
 */
// eslint-disable-next-line react-refresh/only-export-components
export function usePageLinks(): PageLinks {
  const around = useContext(AllowedLinksContext);
  const contract = usePageOrNull()?.props?.contract as PageContract | undefined;
  const allowed = around ? around.allowed : contract?.allowedLinks;
  return useMemo(
    () => ({
      placeOf: (href) => placeOf(href, allowed),
      open: (href, options) => openLink(href, allowed, options),
    }),
    [allowed],
  );
}

export interface PageLinkProps extends Omit<AnchorHTMLAttributes<HTMLAnchorElement>, "href"> {
  href: string | null | undefined;
  /** Loads the page when the pointer rests on the link. */
  prefetch?: "hover";
}

/**
 * A link whose address came from the server. One of the app opens without
 * leaving it, one of another site is a common link, and one that the page does
 * not allow is only its text.
 */
export const PageLink = forwardRef<HTMLAnchorElement, PageLinkProps>(function PageLink(
  { href, prefetch, children, ...rest },
  ref,
) {
  const place = usePageLinks().placeOf(href);

  if (!href || !place) return <span>{children}</span>;
  if (place === "here" && !rest.target) {
    return (
      <Link {...rest} ref={ref} href={href} prefetch={prefetch}>
        {children}
      </Link>
    );
  }
  return (
    <a
      {...rest}
      ref={ref}
      href={href}
      rel={place === "elsewhere" || rest.target ? "noopener noreferrer" : rest.rel}
    >
      {children}
    </a>
  );
});
