import "../../../demo/tailwind.css";

import { useSyncExternalStore } from "react";
import { createRoot } from "react-dom/client";
import {
  BasicShell,
  registerDefaults,
  registerShell,
  setSessionNotice,
  TransportProvider,
} from "@middag-io/react";

import {
  createFetchTransport,
  type Page as FetchPage,
} from "../../../examples/fetch-transport/transport";
import { Page } from "./Page";

registerDefaults();
// Only a test that gives the time in the address has it.
setSessionNotice({
  leaveAfterMinutes: Number(new URLSearchParams(window.location.search).get("leaveAfter") ?? 0),
});
registerShell("basic", BasicShell);

const app = createFetchTransport(
  JSON.parse(document.getElementById("page")!.textContent!) as FetchPage,
);

function App() {
  const { page, id } = useSyncExternalStore(app.subscribe, app.getScreen);
  return (
    <TransportProvider transport={app.transport} page={page}>
      <Page key={id} />
    </TransportProvider>
  );
}

window.transport = app.transport;

createRoot(document.getElementById("app")!).render(<App />);
app.start();
