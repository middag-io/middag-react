import { useEffect } from "react";
import {
  ContractPage,
  I18nProvider,
  ProgressProvider,
  router,
  TransportErrorReporter,
  usePage,
  type PageContract,
  type Transport,
} from "@middag-io/react";

declare global {
  interface Window {
    /** Set by a test; a full load of the page loses it. */
    firstLoad?: boolean;
    router: typeof router;
    transport: Transport;
    finished: string[];
    /** The token of the page that the components have. */
    csrfToken?: string;
    /** Who the page says that is signed in. */
    person?: string;
  }
}

window.router = router;
window.finished = [];

export function Page() {
  const { props } = usePage<{
    contract: PageContract;
    csrfToken?: string;
    auth?: { name: string } | null;
  }>();

  useEffect(() => {
    window.csrfToken = props.csrfToken;
    window.person = props.auth?.name;
  });
  useEffect(() => router.on("finish", ({ outcome }) => void window.finished.push(outcome)), []);

  return (
    <I18nProvider>
      <ProgressProvider>
        <TransportErrorReporter>
          <ContractPage contract={props.contract} />
        </TransportErrorReporter>
      </ProgressProvider>
    </I18nProvider>
  );
}
