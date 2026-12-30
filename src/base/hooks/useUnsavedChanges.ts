/**
 * useUnsavedChanges — a form says here that it has something typed and not
 * saved, and leaving asks first: a link, the back button, closing the page.
 * While it is so, a new version of the site does not load the page again.
 *
 * Draw the question with `<UnsavedChangesDialog unsaved={unsaved} />`.
 *
 * @example
 * const unsaved = useUnsavedChanges(isDirty);
 *
 * const onAccepted = () => unsaved.accepted(() => setSaved(values));
 *
 * <button onClick={() => unsaved.save(() => router.post(url, values, { onAccepted }))}>
 *   Save
 * </button>
 * <button onClick={() => unsaved.ask(close)}>Close</button>
 * <UnsavedChangesDialog unsaved={unsaved} />
 */

import { useCallback, useContext, useEffect, useMemo, useState } from "react";
import { flushSync } from "react-dom";

import { UnsavedScope } from "@/base/context/UnsavedScope";
import { reloadWhenSaved } from "@/engine/providers/new-version";
import { router } from "@/lib/transport";
import {
  firstUnsaved,
  holdUnsaved,
  leaveSaved,
  leaveUnsaved,
  mayLeaveUnsaved,
  sendSave,
  type UnsavedHolder,
} from "@/lib/unsaved";

export interface UnsavedChanges {
  /** Runs `then` at once when nothing is unsaved, and otherwise when the person agrees. */
  ask: (then: () => void) => void;
  /** Like `ask`, for what takes the person out of the page. */
  leave: (go: () => void) => void;
  /** Sends the save of this form, which asks nothing. */
  save: (send: () => void) => void;
  /**
   * For `onAccepted` of the save. `settle` makes what was sent the saved text,
   * before the browser asks whether something is unsaved.
   */
  accepted: (settle: () => void) => void;
  /** The question on the screen, if there is one. */
  question: { open: boolean; stay: () => void; agree: () => void };
}

/** Draws the page with the saved text at once: the browser leaves right after. */
export function acceptSave(settle: () => void): void {
  leaveSaved();
  flushSync(settle);
}

export function useUnsavedChanges(unsaved: boolean): UnsavedChanges {
  const around = useContext(UnsavedScope);
  const [asked, setAsked] = useState<{ then: () => void } | null>(null);

  useEffect(() => {
    if (!unsaved) return undefined;

    const holder: UnsavedHolder = { ask: (then) => setAsked({ then }) };
    const release = holdUnsaved(holder);
    around?.add(holder);

    const offBefore = router.on("before", ({ partial, again }) => {
      if (partial || mayLeaveUnsaved()) return undefined;
      // One question, also when two forms have something typed.
      if (firstUnsaved() === holder) holder.ask(() => leaveUnsaved(again));
      return false;
    });
    const offOutdated = router.on("outdated", ({ method, partial }) => {
      // The person agreed to leave by a visit. When it did not leave, a part that
      // loads again does not take the text away in its place.
      if (!partial && mayLeaveUnsaved()) return undefined;
      reloadWhenSaved(undefined, method !== "get");
      return false;
    });
    const onUnload = (event: BeforeUnloadEvent) => {
      if (!mayLeaveUnsaved()) event.preventDefault();
    };
    window.addEventListener("beforeunload", onUnload);

    return () => {
      window.removeEventListener("beforeunload", onUnload);
      offBefore();
      offOutdated();
      around?.delete(holder);
      release();
      setAsked(null);
    };
  }, [unsaved, around]);

  const ask = useCallback(
    (then: () => void) => {
      if (unsaved) setAsked({ then });
      else then();
    },
    [unsaved],
  );
  const leave = useCallback(
    (go: () => void) => {
      if (unsaved) setAsked({ then: () => leaveUnsaved(go) });
      else go();
    },
    [unsaved],
  );

  return useMemo(
    () => ({
      ask,
      leave,
      save: sendSave,
      accepted: acceptSave,
      question: {
        open: asked !== null,
        stay: () => setAsked(null),
        agree: () => {
          setAsked(null);
          asked?.then();
        },
      },
    }),
    [ask, leave, asked],
  );
}
