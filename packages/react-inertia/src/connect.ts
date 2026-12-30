import { describeHostPage, setTransport, type HostPage } from "@middag-io/react";

import { watchHistory } from "./history";
import { inertiaTransport, mayLeave } from "./transport";

/** What every host needs, with the names of its own page. */
export function connectHost(page: HostPage): () => void {
  describeHostPage(page);
  setTransport(inertiaTransport);
  return watchHistory(mayLeave);
}
