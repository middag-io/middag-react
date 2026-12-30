import type { ReactNode } from "react";
import { usePage } from "@inertiajs/react";
import { TransportProvider } from "@middag-io/react";

import { inertiaTransport } from "./transport";

/**
 * Gives the page of Inertia to the components of `@middag-io/react`. It goes
 * inside `<App>` of `createInertiaApp`, around everything else of the library.
 */
export function InertiaProvider({ children }: { children: ReactNode }) {
  const page = usePage();
  return (
    <TransportProvider transport={inertiaTransport} page={page}>
      {children}
    </TransportProvider>
  );
}
