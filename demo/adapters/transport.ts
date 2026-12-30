/**
 * The connector of the demo: there is no server, so a visit only changes the
 * route, and a save only says in the console what it would send.
 */
import type { Transport } from "@middag-io/react";

let navigate: ((to: string) => void) | null = null;

export function setNavigate(fn: (to: string) => void): void {
  navigate = fn;
}

export const demoTransport: Transport = {
  visit(url, { method = "get", data, onSuccess, onFinish } = {}) {
    if (method === "get" && navigate) navigate(url);
    else console.log(`[demo] ${method.toUpperCase()}`, url, data ?? "");
    onSuccess?.();
    onFinish?.();
  },
  reload({ onSuccess, onFinish } = {}) {
    onSuccess?.();
    onFinish?.();
  },
  on: () => () => {},
};
