import "../../demo/tailwind.css";

import { useSyncExternalStore } from "react";
import { createRoot } from "react-dom/client";
import {
  BasicShell,
  ContractPage,
  I18nProvider,
  registerDefaults,
  registerShell,
  TransportProvider,
  usePage,
  type PageContract,
} from "@middag-io/react";

import { createFetchTransport, type Page } from "./transport";

registerDefaults();
registerShell("basic", BasicShell);

const first = JSON.parse(document.getElementById("page")!.textContent!) as Page;
const app = createFetchTransport(first);

function Screen() {
  const { props } = usePage<{ contract: PageContract }>();
  return <ContractPage contract={props.contract} />;
}

function App() {
  const { page, id } = useSyncExternalStore(app.subscribe, app.getScreen);
  return (
    <TransportProvider transport={app.transport} page={page}>
      <I18nProvider>
        <Screen key={id} />
      </I18nProvider>
    </TransportProvider>
  );
}

createRoot(document.getElementById("app")!).render(<App />);
app.start();
