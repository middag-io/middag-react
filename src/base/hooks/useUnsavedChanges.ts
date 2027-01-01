/**
 * useUnsavedChanges — a form says here that it has something typed and not
 * saved, and leaving asks first: a link, the back button, closing the page.
 * While it is so, a new version of the site does not load the page again. When
 * another form was saved and the answer is another page, that asks too.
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

import { useCallback, useContext, useEffect, useMemo, useRef, useState } from "react";
import { flushSync } from "react-dom";

import { UnsavedScope } from "@/base/context/UnsavedScope";
import { reloadWhenSaved } from "@/engine/providers/new-version";
import { tellSentAway, whenSamePerson } from "@/engine/providers/session-notice";
import { router } from "@/lib/transport";
import { usePageOrNull } from "@/lib/transport-react";
import {
  firstLeftOut,
  firstUnsaved,
  holdUnsaved,
  leaveSaved,
  leaveUnsaved,
  mayLeaveUnsaved,
  sendSave,
  visitBegins,
  type UnsavedHolder,
} from "@/lib/unsaved";

export interface UnsavedChanges {
  /** Runs `then` at once when nothing is unsaved, and otherwise when the person agrees. */
  ask: (then: () => void) => void;
  /** Like `ask`, for what takes the person out of the page. */
  leave: (go: () => void) => void;
  /**
   * Sends the save of this form, which asks nothing. While the notice of a
   * session that ended is on the screen, `send` waits until the server says who
   * is signed in. When it is not sent, `stopped` is called in its place.
   */
  save: (send: () => void, stopped?: () => void) => void;
  /**
   * For `onAccepted` of the save. `settle` makes what was sent the saved text,
   * before the browser asks whether something is unsaved.
   */
  accepted: (settle: () => void) => void;
  /** The question on the screen, if there is one. */
  question: {
    open: boolean;
    /** Another form was saved, and its answer waits: this text is what would be lost. */
    afterSave: boolean;
    stay: () => void;
    agree: () => void;
  };
}

/** Draws the page with the saved text at once: the browser leaves right after. */
export function acceptSave(settle: () => void): void {
  leaveSaved();
  flushSync(settle);
}

export function useUnsavedChanges(unsaved: boolean): UnsavedChanges {
  const around = useContext(UnsavedScope);
  const [asked, setAsked] = useState<{ then: () => void; afterSave?: boolean } | null>(null);
  const [holder] = useState<UnsavedHolder>(() => ({ ask: (then) => setAsked({ then }) }));
  /** Ends the answer that waits for the person. */
  const letGo = useRef<(() => void) | null>(null);

  const page = usePageOrNull();
  const props = useRef(page?.props);
  useEffect(() => {
    props.current = page?.props;
  });

  useEffect(() => {
    if (!unsaved) return undefined;

    const release = holdUnsaved(holder);
    around.forEach((scope) => scope.add(holder));

    const offBefore = router.on("before", ({ method, partial, again }) => {
      // A block that loads itself again says nothing about the save that is on its way.
      if (method !== "get") visitBegins();
      if (partial || mayLeaveUnsaved()) return undefined;
      // One question, also when two forms have something typed.
      if (firstUnsaved() === holder) holder.ask(() => leaveUnsaved(again));
      return false;
    });
    const offArrived = router.on("arrived", ({ go, stay }) => {
      if (mayLeaveUnsaved() || firstLeftOut() !== holder) return undefined;
      letGo.current = stay;
      setAsked({ then: () => leaveUnsaved(go), afterSave: true });
      return false;
    });
    const offOutdated = router.on("outdated", ({ method, partial }) => {
      // The person agreed to leave by a visit. When it did not leave, a part that
      // loads again does not take the text away in its place.
      if (!partial && mayLeaveUnsaved()) return undefined;
      reloadWhenSaved(undefined, method !== "get");
      return false;
    });
    const offSentAway = router.on("sentAway", ({ url, method }) => {
      // Nobody asked to leave by what loads again, also when they agreed to go elsewhere.
      if (method !== "get" && mayLeaveUnsaved()) return undefined;
      tellSentAway(url, props.current);
      return false;
    });
    const onUnload = (event: BeforeUnloadEvent) => {
      if (!mayLeaveUnsaved()) event.preventDefault();
    };
    window.addEventListener("beforeunload", onUnload);

    return () => {
      window.removeEventListener("beforeunload", onUnload);
      offBefore();
      offArrived();
      offOutdated();
      offSentAway();
      around.forEach((scope) => scope.delete(holder));
      release();
      setAsked(null);
      letGo.current?.();
      letGo.current = null;
    };
  }, [unsaved, around, holder]);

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
      save: (send, stopped) => whenSamePerson(() => sendSave(send, holder), stopped),
      accepted: acceptSave,
      question: {
        open: asked !== null,
        afterSave: asked?.afterSave === true,
        stay: () => {
          setAsked(null);
          letGo.current?.();
          letGo.current = null;
        },
        agree: () => {
          setAsked(null);
          asked?.then();
        },
      },
    }),
    [ask, leave, asked, holder],
  );
}
