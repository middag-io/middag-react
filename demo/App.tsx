/**
 * FREE demo app — client-side routing over Community PageContracts.
 *
 * Each route wraps a static PageContract in a TransportProvider,
 * mirroring what a real host sends over the wire (contract JSON with
 * backend-resolved strings). No react-pro, no host-sim chrome.
 */
import { useEffect } from "react";
import { BrowserRouter, Route, Routes, useNavigate } from "react-router";
import { ContractPage, I18nProvider, TransportProvider } from "@middag-io/react";
import type { PageContract } from "@middag-io/react";

import { demoTransport, setNavigate } from "./adapters/transport";
import { loginContract } from "./pages/login";
import { taskDetailContract, taskDetailEditablePanel } from "./pages/task-detail";
import { editTaskContract, newTaskContract } from "./pages/task-form";
import { tasksContract, tasksEditablePanel } from "./pages/tasks";

function NavigateBridge() {
  const navigate = useNavigate();
  useEffect(() => {
    setNavigate((to: string) => navigate(to));
  }, [navigate]);
  return null;
}

const sharedProps = {
  // The dev user holds `demo/tasks:edit` and NOT `demo/tasks:archive`, so the
  // tasks table shows one capability-gated row action and hides the other.
  auth: {
    id: "1",
    name: "Dev User",
    email: "dev@localhost",
    capabilities: ["demo/tasks:edit"],
  },
  theme: { appearance: "light" as const, strings: {} as Record<string, string> },
  flash: {},
  locale: "en",
  scope: { extension: null, context: "global" },
};

function buildNavigation(activeKey: string) {
  return {
    tree: [
      { key: "tasks", label: "Tasks", icon: "list-check", href: "/", children: [] },
      { key: "tasks.new", label: "New task", icon: "plus", href: "/tasks/new", children: [] },
    ],
    footer: [],
    activeKey,
  };
}

function MockRoute({
  contract,
  activeKey,
  pageProps = {},
}: {
  contract: PageContract;
  activeKey: string;
  pageProps?: Record<string, unknown>;
}) {
  return (
    <TransportProvider
      transport={demoTransport}
      page={{
        props: { ...sharedProps, ...pageProps, contract, navigation: buildNavigation(activeKey) },
        url: window.location.pathname,
      }}
    >
      <ContractPage contract={contract} />
    </TransportProvider>
  );
}

export function App() {
  return (
    <TransportProvider
      transport={demoTransport}
      page={{
        props: { ...sharedProps, contract: null, navigation: buildNavigation("") },
        url: "/",
      }}
    >
      <I18nProvider>
        <BrowserRouter>
          <NavigateBridge />
          <Routes>
            <Route path="/login" element={<MockRoute contract={loginContract} activeKey="" />} />
            <Route
              path="/"
              element={
                <MockRoute
                  contract={tasksContract}
                  activeKey="tasks"
                  pageProps={{ editablePanel: tasksEditablePanel }}
                />
              }
            />
            <Route
              path="/tasks/new"
              element={<MockRoute contract={newTaskContract} activeKey="tasks.new" />}
            />
            <Route
              path="/tasks/:id/edit"
              element={<MockRoute contract={editTaskContract} activeKey="tasks" />}
            />
            <Route
              path="/tasks/:id"
              element={
                <MockRoute
                  contract={taskDetailContract}
                  activeKey="tasks"
                  pageProps={{ editablePanel: taskDetailEditablePanel }}
                />
              }
            />
          </Routes>
        </BrowserRouter>
      </I18nProvider>
    </TransportProvider>
  );
}
