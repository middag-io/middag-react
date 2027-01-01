/**
 * RichTextField — a small rich-text editor for the `richtext` form field.
 *
 * Value: an HTML fragment (see `richtext-html.ts` for the format and the
 * sanitising on the way in and out). Bold, italic, links and bulleted or
 * numbered lists, nothing else.
 *
 * Lazy-loaded by `FormField`: the editor (Lexical) loads only when a richtext
 * field renders. Lexical may be imported only here and in `richtext-html.ts`.
 *
 * A new link follows `PageContract.allowedLinks`. One that the value already had
 * stays while the field is edited, so that a save does not take it out without
 * a word; a field that only shows the value draws it as text.
 *
 * Without an edit the field never reports a value: a value that differs from
 * the editor output only in markup is left as the host sent it.
 */

import {
  useCallback,
  useEffect,
  useId,
  useLayoutEffect,
  useRef,
  useState,
  type KeyboardEvent,
  type ReactElement,
  type ReactNode,
} from "react";
import { $isLinkNode, $toggleLink } from "@lexical/link";
import {
  $isListNode,
  INSERT_ORDERED_LIST_COMMAND,
  INSERT_UNORDERED_LIST_COMMAND,
  REMOVE_LIST_COMMAND,
} from "@lexical/list";
import { LexicalComposer, type InitialConfigType } from "@lexical/react/LexicalComposer";
import { useLexicalComposerContext } from "@lexical/react/LexicalComposerContext";
import { ContentEditable } from "@lexical/react/LexicalContentEditable";
import { LexicalErrorBoundary } from "@lexical/react/LexicalErrorBoundary";
import { HistoryPlugin } from "@lexical/react/LexicalHistoryPlugin";
import { LinkPlugin } from "@lexical/react/LexicalLinkPlugin";
import { ListPlugin } from "@lexical/react/LexicalListPlugin";
import { OnChangePlugin } from "@lexical/react/LexicalOnChangePlugin";
import { RichTextPlugin } from "@lexical/react/LexicalRichTextPlugin";
import { $findMatchingParent } from "@lexical/utils";
import {
  $getSelection,
  $isRangeSelection,
  $setSelection,
  CLEAR_HISTORY_COMMAND,
  FORMAT_TEXT_COMMAND,
  HISTORY_MERGE_TAG,
  type BaseSelection,
  type EditorState,
  type LexicalEditor,
} from "lexical";
import { BoldIcon, ItalicIcon, LinkIcon, ListIcon, ListOrderedIcon } from "lucide-react";

import { usePageLinks } from "@/engine/PageLinks";
import { useTranslation } from "@/i18n/useTranslation";
import { cn } from "@/lib/utils";
import { Button } from "@/primitives/reui/button";
import { Input } from "@/primitives/reui/input";
import { Popover, PopoverContent, PopoverTrigger } from "@/primitives/reui/popover";

import {
  $exportRichtext,
  $importRichtext,
  isAllowedRichtextHref,
  registerRichtextRules,
  RICHTEXT_NODES,
  sanitizeRichtextHtml,
  type AllowHref,
} from "./richtext-html";

export interface RichTextFieldProps {
  id: string;
  labelId?: string;
  value: unknown;
  onChange: (value: string) => void;
  placeholder?: string;
  disabled?: boolean;
  readOnly?: boolean;
  required?: boolean;
  error?: string;
  helpTextId?: string;
  errorId?: string;
}

const THEME: InitialConfigType["theme"] = {
  paragraph: "my-1 first:mt-0 last:mb-0",
  text: { bold: "font-bold", italic: "italic" },
  list: {
    ul: "my-1 list-disc ps-6",
    ol: "my-1 list-decimal ps-6",
    listitem: "my-0.5",
    nested: { listitem: "list-none" },
  },
  link: "text-primary underline underline-offset-2",
};

/** Applies the value-format rules before any content is loaded. */
function RulesPlugin({ allow }: { allow: AllowHref }): null {
  const [editor] = useLexicalComposerContext();
  useLayoutEffect(() => registerRichtextRules(editor, allow), [editor, allow]);
  return null;
}

/** Follows the field's read-only and disabled state. */
function EditablePlugin({ editable }: { editable: boolean }): null {
  const [editor] = useLexicalComposerContext();
  useEffect(() => {
    editor.setEditable(editable);
  }, [editor, editable]);
  return null;
}

interface Synced {
  /** The last value loaded into the editor or reported by it. */
  value: unknown;
  /** The editor output for that value. */
  html: string;
  editable: boolean;
}

/**
 * Loads the value into the editor and reports edits.
 *
 * A value is loaded on mount and whenever it changes to something the editor
 * did not report itself (a form reset). An edit is reported only when the
 * editor output differs from the output for the current value.
 */
function ValueSyncPlugin({
  value,
  onChange,
  editable,
  allow,
  stored,
}: {
  value: unknown;
  onChange: (value: string) => void;
  editable: boolean;
  allow: AllowHref;
  /** The link targets that the value came with. */
  stored: Set<string>;
}): ReactElement {
  const [editor] = useLexicalComposerContext();
  const syncedRef = useRef<Synced | null>(null);

  useLayoutEffect(() => {
    const synced = syncedRef.current;
    const same = synced && (value === synced.value || value === synced.html);
    if (same && editable === synced.editable) return;
    if (!same && typeof value === "string") {
      stored.clear();
      sanitizeRichtextHtml(value, (href) => Boolean(stored.add(href)));
    }
    editor.update(() => $importRichtext(editor, value, allow), {
      discrete: true,
      tag: HISTORY_MERGE_TAG,
    });
    syncedRef.current = { value, html: editor.read(() => $exportRichtext(editor)), editable };
    // A reset is not an edit the user can undo.
    if (synced) editor.dispatchCommand(CLEAR_HISTORY_COMMAND, undefined);
    // eslint-disable-next-line react-hooks/exhaustive-deps -- another rule of the page does not load the text again
  }, [editor, value, editable]);

  const handleChange = useCallback(
    (_state: EditorState, current: LexicalEditor) => {
      const html = current.read(() => $exportRichtext(current));
      if (syncedRef.current && html === syncedRef.current.html) return;
      syncedRef.current = { value: html, html, editable };
      onChange(html);
    },
    [onChange, editable],
  );

  return <OnChangePlugin ignoreSelectionChange onChange={handleChange} />;
}

interface ToolbarState {
  bold: boolean;
  italic: boolean;
  link: string | null;
  list: "bullet" | "number" | null;
}

const IDLE: ToolbarState = { bold: false, italic: false, link: null, list: null };

function $readToolbarState(): ToolbarState {
  const selection = $getSelection();
  if (!$isRangeSelection(selection)) return IDLE;
  const anchor = selection.anchor.getNode();
  const link = $findMatchingParent(anchor, $isLinkNode);
  const list = $findMatchingParent(anchor, $isListNode);
  const listType = list && $isListNode(list) ? list.getListType() : null;
  return {
    bold: selection.hasFormat("bold"),
    italic: selection.hasFormat("italic"),
    link: link && $isLinkNode(link) ? link.getURL() : null,
    list: listType === "bullet" || listType === "number" ? listType : null,
  };
}

function ToolbarButton({
  label,
  pressed,
  onPress,
  children,
}: {
  label: string;
  pressed: boolean;
  onPress: () => void;
  children: ReactNode;
}): ReactElement {
  return (
    <Button
      type="button"
      variant="ghost"
      size="icon-sm"
      aria-label={label}
      aria-pressed={pressed}
      className="aria-pressed:bg-accent aria-pressed:text-accent-foreground"
      // Keep the editor selection while the button is pressed.
      onMouseDown={(event) => event.preventDefault()}
      onClick={onPress}
    >
      {children}
    </Button>
  );
}

function LinkControl({ current }: { current: string | null }): ReactElement {
  const [editor] = useLexicalComposerContext();
  const { t } = useTranslation();
  const { placeOf } = usePageLinks();
  const [open, setOpen] = useState(false);
  const [url, setUrl] = useState("");
  const [invalid, setInvalid] = useState(false);
  const selectionRef = useRef<BaseSelection | null>(null);
  const inputId = `richtext-link-${useId()}`;

  function handleOpenChange(next: boolean): void {
    if (next) {
      // The popover takes focus; remember where the link goes.
      selectionRef.current = editor.read(() => $getSelection()?.clone() ?? null);
      setUrl(current ?? "");
      setInvalid(false);
    }
    setOpen(next);
  }

  function applyLink(target: string | null): void {
    editor.update(() => {
      if (selectionRef.current) $setSelection(selectionRef.current.clone());
      $toggleLink(target);
    });
    setOpen(false);
    editor.focus();
  }

  function apply(): void {
    const target = url.trim();
    if (!isAllowedRichtextHref(target) || !placeOf(target)) {
      setInvalid(true);
      return;
    }
    applyLink(target);
  }

  function handleKeyDown(event: KeyboardEvent<HTMLInputElement>): void {
    if (event.key === "Enter") {
      // The field sits inside the host form; Enter must not submit it.
      event.preventDefault();
      apply();
    }
  }

  return (
    <Popover open={open} onOpenChange={handleOpenChange}>
      <PopoverTrigger asChild>
        <Button
          type="button"
          variant="ghost"
          size="icon-sm"
          aria-label={t("middag.ui.form.richtext_link")}
          aria-pressed={current !== null}
          className="aria-pressed:bg-accent aria-pressed:text-accent-foreground"
          onMouseDown={(event) => event.preventDefault()}
        >
          <LinkIcon />
        </Button>
      </PopoverTrigger>
      <PopoverContent align="start" className="w-72 space-y-2 p-3">
        <label htmlFor={inputId} className="type-body font-medium">
          {t("middag.ui.form.richtext_link_url")}
        </label>
        <Input
          id={inputId}
          type="url"
          value={url}
          onChange={(event) => {
            setUrl(event.target.value);
            setInvalid(false);
          }}
          onKeyDown={handleKeyDown}
          placeholder="https://"
          aria-invalid={invalid || undefined}
          aria-describedby={invalid ? `${inputId}-error` : undefined}
        />
        {invalid && (
          <p id={`${inputId}-error`} className="text-destructive type-body-sm" aria-live="polite">
            {t("middag.ui.form.richtext_link_invalid")}
          </p>
        )}
        <div className="flex justify-end gap-2">
          {current !== null && (
            <Button type="button" variant="ghost" defaultSize="sm" onClick={() => applyLink(null)}>
              {t("middag.ui.form.richtext_unlink")}
            </Button>
          )}
          <Button type="button" defaultSize="sm" onClick={apply}>
            {t("middag.ui.form.richtext_link_apply")}
          </Button>
        </div>
      </PopoverContent>
    </Popover>
  );
}

function Toolbar({ id }: { id: string }): ReactElement {
  const [editor] = useLexicalComposerContext();
  const { t } = useTranslation();
  const [state, setState] = useState<ToolbarState>(IDLE);

  useEffect(
    () =>
      editor.registerUpdateListener(({ editorState }) => {
        setState(editorState.read($readToolbarState, { editor }));
      }),
    [editor],
  );

  return (
    <div
      role="toolbar"
      aria-label={t("middag.ui.form.richtext_toolbar")}
      aria-controls={id}
      className="border-input flex flex-wrap items-center gap-0.5 border-b p-1"
    >
      <ToolbarButton
        label={t("middag.ui.form.richtext_bold")}
        pressed={state.bold}
        onPress={() => editor.dispatchCommand(FORMAT_TEXT_COMMAND, "bold")}
      >
        <BoldIcon />
      </ToolbarButton>
      <ToolbarButton
        label={t("middag.ui.form.richtext_italic")}
        pressed={state.italic}
        onPress={() => editor.dispatchCommand(FORMAT_TEXT_COMMAND, "italic")}
      >
        <ItalicIcon />
      </ToolbarButton>
      <LinkControl current={state.link} />
      <ToolbarButton
        label={t("middag.ui.form.richtext_bullet_list")}
        pressed={state.list === "bullet"}
        onPress={() =>
          state.list === "bullet"
            ? editor.dispatchCommand(REMOVE_LIST_COMMAND, undefined)
            : editor.dispatchCommand(INSERT_UNORDERED_LIST_COMMAND, undefined)
        }
      >
        <ListIcon />
      </ToolbarButton>
      <ToolbarButton
        label={t("middag.ui.form.richtext_ordered_list")}
        pressed={state.list === "number"}
        onPress={() =>
          state.list === "number"
            ? editor.dispatchCommand(REMOVE_LIST_COMMAND, undefined)
            : editor.dispatchCommand(INSERT_ORDERED_LIST_COMMAND, undefined)
        }
      >
        <ListOrderedIcon />
      </ToolbarButton>
    </div>
  );
}

export function RichTextField({
  id,
  labelId,
  value,
  onChange,
  placeholder,
  disabled,
  readOnly,
  required,
  error,
  helpTextId,
  errorId,
}: RichTextFieldProps): ReactElement {
  const editable = !disabled && !readOnly;
  const { placeOf } = usePageLinks();
  const [stored] = useState(() => new Set<string>());
  const allow = useCallback<AllowHref>(
    (href) => placeOf(href) !== null || (editable && stored.has(href)),
    [placeOf, editable, stored],
  );
  const describedBy =
    [error ? errorId : undefined, helpTextId].filter(Boolean).join(" ") || undefined;

  const editableProps = {
    id,
    ariaLabelledBy: labelId,
    ariaDescribedBy: describedBy,
    ariaInvalid: error ? true : undefined,
    ariaRequired: required || undefined,
    ariaMultiline: true,
    className: "min-h-24 px-3 py-2 type-body outline-none",
  };

  // The initial config is read once by the composer.
  const [initialConfig] = useState<InitialConfigType>(() => ({
    namespace: "middag-richtext",
    nodes: [...RICHTEXT_NODES],
    editable,
    theme: THEME,
    onError: (err: Error) => {
      throw err;
    },
  }));

  return (
    <LexicalComposer initialConfig={initialConfig}>
      <div
        data-slot="richtext"
        className={cn(
          "border-input dark:bg-input/30 rounded-small border shadow-xs",
          "focus-within:border-ring focus-within:ring-ring/50 focus-within:ring-[3px]",
          error && "border-destructive",
          !editable && "bg-muted/40",
          disabled && "opacity-disabled",
        )}
      >
        {editable && <Toolbar id={id} />}
        <div className="relative">
          <RichTextPlugin
            contentEditable={
              placeholder ? (
                <ContentEditable
                  {...editableProps}
                  aria-placeholder={placeholder}
                  placeholder={
                    <div className="text-muted-foreground type-body pointer-events-none absolute top-2 left-3">
                      {placeholder}
                    </div>
                  }
                />
              ) : (
                <ContentEditable {...editableProps} />
              )
            }
            ErrorBoundary={LexicalErrorBoundary}
          />
        </div>
      </div>
      <RulesPlugin allow={allow} />
      <HistoryPlugin />
      <ListPlugin />
      <LinkPlugin validateUrl={(url) => isAllowedRichtextHref(url) && allow(url)} />
      <EditablePlugin editable={editable} />
      <ValueSyncPlugin
        value={value}
        onChange={onChange}
        editable={editable}
        allow={allow}
        stored={stored}
      />
    </LexicalComposer>
  );
}
