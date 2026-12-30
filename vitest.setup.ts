import "@testing-library/jest-dom/vitest";

import { setTransport } from "./src/lib/transport";

// Every page has a transport. This one goes nowhere: a test that asks where a
// visit went spies on `router` or sets its own.
setTransport({ visit: () => {}, reload: () => {}, on: () => () => {} });
