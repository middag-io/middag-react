/**
 * What was typed on this page and not saved yet. Each form says it here, and
 * whoever would leave the page, or load it again, asks here first.
 */

export interface UnsavedHolder {
  /** Asks the person, and calls `then` when they agree to lose the text. */
  ask(then: () => void): void;
}

/** In the order they were typed in: the first one asks. */
const holders = new Set<UnsavedHolder>();
const watchers = new Set<() => void>();
let telling = false;

function tell(): void {
  if (telling) return;
  telling = true;
  // Together: an effect that runs again leaves and comes back in the same turn.
  queueMicrotask(() => {
    telling = false;
    [...watchers].forEach((watcher) => watcher());
  });
}

/** @returns the function that says the text was saved, undone or removed */
export function holdUnsaved(holder: UnsavedHolder): () => void {
  holders.add(holder);
  tell();
  return () => {
    holders.delete(holder);
    tell();
  };
}

export const hasUnsaved = (): boolean => holders.size > 0;

export const firstUnsaved = (): UnsavedHolder | undefined => holders.values().next().value;

export function onUnsavedChange(watcher: () => void): () => void {
  watchers.add(watcher);
  return () => void watchers.delete(watcher);
}

/**
 * Runs now, or as soon as nothing is unsaved.
 *
 * @returns the function that gives up waiting
 */
export function whenNothingUnsaved(run: () => void): () => void {
  if (!hasUnsaved()) {
    run();
    return () => {};
  }
  const off = onUnsavedChange(() => {
    if (hasUnsaved() || leavingSaved) return;
    off();
    run();
  });
  return off;
}

let agreed = false;
let leavingSaved = false;
const NEXT_ACTS = ["pointerdown", "keydown", "input"] as const;

const forget = () => {
  agreed = false;
  if (leavingSaved) {
    leavingSaved = false;
    // They stayed: what was waiting for the text may go on.
    tell();
  }
  NEXT_ACTS.forEach((act) => window.removeEventListener(act, forget, true));
};

/**
 * Leaves with the text that the person agreed to lose. It holds until the next
 * thing they do on the page: a visit that needs a full load is not asked about
 * twice, and a text that stayed because the visit failed is asked about again.
 */
export function leaveUnsaved(go: () => void): void {
  agreed = true;
  NEXT_ACTS.forEach((act) => window.addEventListener(act, forget, true));
  go();
}

/**
 * The browser is about to open the page that a save answered with. Until the
 * next thing the person does, nothing that waited for the text loads this page
 * again in its place.
 */
export function leaveSaved(): void {
  leavingSaved = true;
  NEXT_ACTS.forEach((act) => window.addEventListener(act, forget, true));
}

let saving = false;
/** The form whose save was sent last. */
let saver: UnsavedHolder | null = null;

/** Sends the save of a form: the visit it starts is not a way out. */
export function sendSave(send: () => void, holder: UnsavedHolder): void {
  saving = true;
  saver = holder;
  try {
    send();
  } finally {
    saving = false;
  }
}

/** Something is sent: when it is not the save of a form, its answer has the text of every form in its way. */
export function visitBegins(): void {
  if (!saving) saver = null;
}

/** The first form that has a text which the save that was sent does not carry. */
export const firstLeftOut = (): UnsavedHolder | undefined =>
  [...holders].find((holder) => holder !== saver);

/** Whether a visit, or the browser, may leave without a question. */
export const mayLeaveUnsaved = (): boolean => agreed || saving || !hasUnsaved();
