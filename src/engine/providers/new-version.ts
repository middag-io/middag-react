/**
 * A new version of the site was published while the page was open.
 *
 * The page is loaded again by itself only while nothing is typed on it.
 * Otherwise a notice stays on the screen, and the person loads it again when
 * they want to.
 */

import { toast } from "sonner";

import { i18n } from "@/i18n/instance";
import { hasUnsaved, whenNothingUnsaved } from "@/lib/unsaved";

const NOTICE = "middag-new-version";
const SEEN_KEY = "middag.missing-file-reload";

const loadAgain = () => window.location.reload();

/** Whether the notice on the screen is about a save that may not have arrived. */
let unsure = false;

/**
 * @param sent whether the page became old in the middle of a save, so nobody
 *   knows here if the server took it. It stays said until the notice goes away
 *
 * @returns the function that takes the notice away
 */
export function tellNewVersion(reload: () => void = loadAgain, sent = false): () => void {
  unsure ||= sent;
  toast.warning(i18n.t(unsure ? "middag.ui.version.sent" : "middag.ui.version.new"), {
    id: NOTICE,
    duration: Infinity,
    dismissible: false,
    action: {
      label: i18n.t("middag.ui.version.reload"),
      onClick: (event) => {
        // The browser asks about the text too, and the person may change their mind.
        event.preventDefault();
        reload();
      },
    },
  });
  return () => {
    unsure = false;
    toast.dismiss(NOTICE);
  };
}

let waiting = false;

/** Tells the person, and loads the page again when nothing is typed any more. */
export function reloadWhenSaved(reload: () => void = loadAgain, sent = false): void {
  const forget = tellNewVersion(reload, sent);
  // Each request of a page that updates by itself says it again.
  if (waiting) return;
  waiting = true;
  whenNothingUnsaved(() => {
    waiting = false;
    forget();
    reload();
  });
}

/** What each browser, and webpack, says when a file of the code did not come. */
const MISSING_FILE =
  /dynamically imported module|importing a module script failed|unable to preload css|ChunkLoadError|loading (css )?chunk/i;

/** Whether a part of the page failed because its file is not on the server any more. */
export function isMissingFile(error: unknown): error is Error {
  // Without a network every file is missing, and to load again loses the page.
  if (!(error instanceof Error) || navigator.onLine === false) return false;
  return MISSING_FILE.test(`${error.name}: ${error.message}`);
}

/** The files that this tab already loaded the page again for. */
function seenFiles(): string[] {
  try {
    const kept: unknown = JSON.parse(window.sessionStorage.getItem(SEEN_KEY) ?? "[]");
    return Array.isArray(kept) ? kept.map(String) : [];
  } catch {
    return [];
  }
}

/** Notes the file down. False: this tab cannot remember, so it must not load again. */
function noteFile(file: string): boolean {
  try {
    window.sessionStorage.setItem(SEEN_KEY, JSON.stringify([...seenFiles(), file]));
    return true;
  } catch {
    return false;
  }
}

/**
 * Loads the page again for a file that is not there, once for each file: its
 * name changes with the version. The second time it only tells the person.
 */
export function reloadForMissingFile(error: Error, reload: () => void = loadAgain): void {
  // The name of the file is in the message.
  if (seenFiles().includes(error.message)) {
    toast.error(i18n.t("middag.ui.version.stuck"), { id: NOTICE });
    return;
  }
  const again = () => {
    if (noteFile(error.message)) reload();
    else toast.error(i18n.t("middag.ui.version.stuck"), { id: NOTICE });
  };
  if (hasUnsaved()) reloadWhenSaved(again);
  else again();
}
