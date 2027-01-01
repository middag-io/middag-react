import { describeHostPage, setTransport, type HostPage } from "@middag-io/react";

import { watchHistory } from "./history";
import { inertiaTransport, mayLeave, watchReloads } from "./transport";

let stop: (() => void) | null = null;

/** What every host needs, with the names of its own page. */
export function connectHost(page: HostPage): () => void {
  describeHostPage(page);
  setTransport(inertiaTransport);
  stop?.();
  const offHistory = watchHistory(mayLeave);
  const offReloads = watchReloads();
  stop = () => {
    offHistory();
    offReloads();
    stop = null;
  };
  return stop;
}
