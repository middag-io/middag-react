/**
 * The server sent this page to another one, as it does when the session ended,
 * and something typed kept the page on the screen.
 *
 * A notice stays there, and nothing is sent before the server says who is
 * signed in: another person may have signed in on this browser in the meantime.
 */

import { toast } from "sonner";

import { i18n } from "@/i18n/instance";
import { holdFetches, releaseFetches } from "@/lib/host-pending";
import { isForBrowser, oncePageShown, router } from "@/lib/transport";
import { leaveUnsaved, mayLeaveUnsaved, whenNothingUnsaved } from "@/lib/unsaved";

const NOTICE = "middag-session";

/** A check with no answer in this time failed. */
const LONGEST_CHECK_MS = 15_000;

/** The page may have nothing new to draw after the check. */
const LONGEST_DRAW_MS = 500;

const TEXTS = {
  /** The server only sent the page elsewhere: nobody knows here why. */
  maybe: "middag.ui.session.maybe",
  /** The server said that nobody is signed in, where somebody was. */
  ended: "middag.ui.session.ended",
  other: "middag.ui.session.other",
  /** Nobody can tell who is signed in, so there is no save to come back for. */
  copy: "middag.ui.session.copy",
} as const;

type Said = keyof typeof TEXTS;

/** The id of who is signed in, null for nobody, and undefined when the server does not say. */
type Who = string | null | undefined;

function whoIn(props: Record<string, unknown> | undefined): Who {
  const auth = props?.auth as { id?: unknown } | null | undefined;
  if (auth === null) return null;
  return auth?.id == null ? undefined : String(auth.id);
}

interface Send {
  go: () => void;
  stopped?: () => void;
}

interface Held {
  who: Who;
  /** Where the server sent the page. */
  place: string;
  /** What the notice says, or null while it is not on the screen. */
  said: Said | null;
  /** What waits for the check that is on its way. */
  waiting: Send | null;
  end: () => void;
}

let held: Held | null = null;
/** What goes out now was checked, or is the check. */
let checked = false;
let leaveAfterMs = 0;

export interface SessionNoticeOptions {
  /**
   * After this time with the notice on the screen, the page leaves by itself,
   * and what was typed is lost. 0, the default: it never does.
   */
  leaveAfterMinutes?: number;
}

/** Sets how the notice of a session that ended works. Call it once, in the entry file. */
export function setSessionNotice({ leaveAfterMinutes = 0 }: SessionNoticeOptions): void {
  leaveAfterMs = leaveAfterMinutes * 60_000;
}

// The buttons of the toast have the color of the warning, and not enough contrast.
const BUTTON = "!ms-0 cursor-pointer";
const MAIN = `${BUTTON} !bg-primary !text-primary-foreground`;
const OTHER = `${BUTTON} !bg-background !text-foreground !border !border-solid !border-input`;

function say(said: Said): void {
  // A part that updates by itself says it again each time.
  if (!held || held.said === said) return;
  held.said = said;
  // They do not pass by the listener of `before`.
  holdFetches();
  const openOther = () => void window.open(held?.place, "_blank", "noopener");
  toast.warning(
    <div className="flex flex-col gap-3">
      <span>{i18n.t(TEXTS[said])}</span>
      <span className="flex flex-wrap gap-2">
        {said !== "copy" && (
          <button type="button" data-button className={MAIN} onClick={openOther}>
            {i18n.t("middag.ui.session.signIn")}
          </button>
        )}
        <button type="button" data-button className={OTHER} onClick={leavePage}>
          {i18n.t("middag.ui.session.leave")}
        </button>
      </span>
    </div>,
    { id: NOTICE, duration: Infinity, dismissible: false },
  );
}

/** The person already said it, so nothing asks about the text. */
function leavePage(): void {
  const place = held?.place;
  if (place) leaveUnsaved(() => window.location.assign(place));
}

/** Leaves when the time is over, also when the computer slept in the meantime. */
function leaveInTime(): () => void {
  if (!leaveAfterMs) return () => {};
  const end = Date.now() + leaveAfterMs;
  const look = () => {
    if (held?.said && Date.now() >= end) leavePage();
  };
  const timer = window.setInterval(look, Math.min(leaveAfterMs, 1000));
  return () => window.clearInterval(timer);
}

/**
 * Tells the person, and keeps the page until nothing is typed any more.
 *
 * @param url where the server sent the page
 * @param props the props of the page on the screen, that say who it is of
 */
export function tellSentAway(url: string, props: Record<string, unknown> | undefined): void {
  const place = isForBrowser(url) ? url : window.location.href;
  if (held) {
    held.place = place;
  } else {
    const { pathname } = window.location;
    const offTime = leaveInTime();
    const offBefore = router.on("before", ({ method, partial, again }) => {
      if (checked) return undefined;
      // Another person may be signed in by now, and their data would come to this screen.
      if (method === "get") return partial && mine.said !== null ? false : undefined;
      // A custom form, or the action of a row, that does not pass by `whenSamePerson`.
      // The question about the text comes first, and then this is asked again.
      if (!partial && !mayLeaveUnsaved()) return undefined;
      whenSamePerson(again);
      return false;
    });
    const end = () => {
      offTime();
      offBefore();
      const { waiting } = mine;
      held = null;
      releaseFetches();
      toast.dismiss(NOTICE);
      waiting?.stopped?.();
    };
    const mine: Held = { who: whoIn(props), place, said: null, waiting: null, end };
    held = mine;
    whenNothingUnsaved(() => {
      // The session may be back, or the person may be on another page already.
      const stays = mine.said !== null && window.location.pathname === pathname;
      mine.end();
      if (stays) window.location.reload();
    });
  }
  // Without knowing who the page is of, nothing would ever be sent.
  if (held.who === undefined) say("copy");
  else if (held.said !== "ended") say("maybe");
}

function asChecked(go: () => void): void {
  checked = true;
  try {
    go();
  } finally {
    checked = false;
  }
}

/** Ends a check: what waited for it goes out when there is nothing to say. */
function settle(mine: Held, said: Said | null): void {
  // The page was left, or the text was undone, in the meantime.
  if (held !== mine) return;
  const { waiting } = mine;
  mine.waiting = null;
  if (said) {
    say(said);
    waiting?.stopped?.();
    return;
  }
  mine.said = null;
  releaseFetches();
  toast.dismiss(NOTICE);
  if (waiting) asChecked(waiting.go);
}

/**
 * Runs `go` now, or, after the notice, only when the server says that the person
 * is the same. The page has the new `csrfToken` by then. Between the answer and
 * the save there is still an instant, that nothing here covers.
 *
 * @param stopped called in the place of `go`: the notice says why
 */
export function whenSamePerson(go: () => void, stopped?: () => void): void {
  if (!held) {
    go();
    return;
  }
  const mine = held;
  if (mine.who === undefined) {
    say("copy");
    stopped?.();
    return;
  }
  const before = mine.waiting;
  mine.waiting = { go, stopped };
  // Asked twice: the last one has what was typed in the meantime.
  if (before) {
    before.stopped?.();
    return;
  }

  const slow = new AbortController();
  const timer = window.setTimeout(() => slow.abort(), LONGEST_CHECK_MS);
  let now: Who;
  let detour = false;
  let drawn: Promise<void> | undefined;
  asChecked(() =>
    router.reload({
      only: ["auth", "csrfToken"],
      preserveErrors: true,
      signal: slow.signal,
      mayShow: (props) => {
        now = whoIn(props);
        // Who sends the token reads it from the page, so the save waits for it.
        drawn = new Promise((resolve) => {
          oncePageShown(resolve);
          window.setTimeout(resolve, LONGEST_DRAW_MS);
        });
        // Nothing about another person goes on the screen.
        return now === mine.who;
      },
      onCancel: () => void (detour = !slow.signal.aborted),
      onFinish: () => {
        window.clearTimeout(timer);
        if (now === mine.who) {
          void drawn?.then(() => settle(mine, null));
        } else if (now === null) settle(mine, "ended");
        else if (now !== undefined) settle(mine, "other");
        else settle(mine, detour ? "maybe" : "copy");
      },
    }),
  );
}
