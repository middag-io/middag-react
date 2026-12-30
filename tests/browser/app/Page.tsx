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
    /** Addresses that the page was asked to leave to. */
    asked: string[];
    answer: boolean;
    /** Set by a test; a full load of the page loses it. */
    firstLoad?: boolean;
    router: typeof router;
    transport: Transport;
    finished: string[];
  }
}

window.router = router;
window.asked = [];
window.answer = false;
window.finished = [];

export function Page() {
  const { props } = usePage<{ contract: PageContract }>();

  // The guard of a page with something not saved, as an app would write it.
  useEffect(
    () =>
      router.on("before", ({ url, partial, method }) => {
        const typed = [...document.querySelectorAll<HTMLInputElement>("form input[type=text]")];
        if (partial || method !== "get" || typed.every((input) => input.value === "")) return true;
        window.asked.push(new URL(url).pathname);
        return window.answer;
      }),
    [],
  );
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
