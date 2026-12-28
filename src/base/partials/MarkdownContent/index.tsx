/**
 * MarkdownContent — renders sanitized markdown with syntax highlighting.
 *
 * Uses react-markdown with rehype-highlight for code blocks and rehype-sanitize
 * for XSS prevention. External links open in a new tab; internal links use
 * Inertia router for SPA navigation.
 */

import {
  createContext,
  useCallback,
  useContext,
  useState,
  type ComponentPropsWithoutRef,
  type ReactElement,
} from "react";
import ReactMarkdown from "react-markdown";
import { CheckmarkSquare01Icon, Copy01Icon } from "@hugeicons/core-free-icons";
import { HugeiconsIcon } from "@hugeicons/react";
import { router } from "@inertiajs/react";
import rehypeHighlight from "rehype-highlight";
import rehypeSanitize, { defaultSchema } from "rehype-sanitize";

import { copyToClipboard } from "@/base/utils/clipboard";
import { useHeadingLevel, type HeadingLevel } from "@/base/utils/heading-level";
import { useTranslation } from "@/i18n/useTranslation";
import { cn } from "@/lib/utils";
import { Skeleton } from "@/primitives/reui/skeleton";

/**
 * True inside a fenced code block. A fence without a language gets no class
 * from the parser, so the class alone cannot tell a block from inline code.
 */
const InsidePre = createContext(false);

function MarkdownCode({ className, children, ...props }: ComponentPropsWithoutRef<"code">) {
  const insidePre = useContext(InsidePre);
  if (!insidePre) {
    return (
      <code className="bg-muted rounded-small type-code-inline px-1.5 py-0.5" {...props}>
        {children}
      </code>
    );
  }
  // Code block (inside <pre>), highlighted by rehype-highlight when it has a language.
  return (
    <code className={cn("type-code-block", className)} {...props}>
      {children}
    </code>
  );
}

/* ------------------------------------------------------------------ */
/*  Types                                                             */
/* ------------------------------------------------------------------ */

export interface MarkdownContentProps {
  content: string;
  maxHeight?: number;
  isLoading?: boolean;
  /**
   * Level of the first headings of the text. By default it is computed from the
   * position on the page (2 right under the page title).
   */
  headingLevel?: HeadingLevel;
}

/* ------------------------------------------------------------------ */
/*  Sanitize schema                                                   */
/* ------------------------------------------------------------------ */

const sanitizeSchema = {
  ...defaultSchema,
  tagNames: (defaultSchema.tagNames ?? []).filter((tag) => tag !== "script" && tag !== "style"),
  attributes: {
    ...defaultSchema.attributes,
    code: [...(defaultSchema.attributes?.code ?? []), "className"],
    span: [...(defaultSchema.attributes?.span ?? []), "className"],
  },
};

/* ------------------------------------------------------------------ */
/*  CodeBlockCopyButton                                               */
/* ------------------------------------------------------------------ */

function CodeBlockCopyButton({ code }: { code: string }): ReactElement {
  const { t } = useTranslation();
  const [copied, setCopied] = useState(false);

  const handleCopy = useCallback(async () => {
    const success = await copyToClipboard(code);
    if (success) {
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    }
  }, [code]);

  return (
    <button
      type="button"
      onClick={handleCopy}
      className="bg-background/80 rounded-small absolute top-2 right-2 p-1 opacity-0 transition-opacity group-hover/codeblock:opacity-100 focus:opacity-100"
      aria-label={t("middag.ui.markdown.copy_code")}
    >
      <HugeiconsIcon
        icon={copied ? CheckmarkSquare01Icon : Copy01Icon}
        className={cn(
          "icon-sm",
          "transition-colors",
          copied ? "text-success-text" : "text-muted-foreground hover:text-foreground",
        )}
      />
    </button>
  );
}

/* ------------------------------------------------------------------ */
/*  Link helpers                                                      */
/* ------------------------------------------------------------------ */

function isExternalUrl(href: string): boolean {
  try {
    const url = new URL(href, window.location.origin);
    return url.origin !== window.location.origin;
  } catch {
    return false;
  }
}

/* ------------------------------------------------------------------ */
/*  Custom renderers                                                  */
/* ------------------------------------------------------------------ */

function extractTextContent(children: React.ReactNode): string {
  if (typeof children === "string") return children;
  if (Array.isArray(children)) return children.map(extractTextContent).join("");
  if (children && typeof children === "object" && "props" in children) {
    // eslint-disable-next-line @typescript-eslint/no-explicit-any -- React children traversal
    return extractTextContent((children as any).props?.children);
  }
  return String(children ?? "");
}

/** Look of each depth written in the text (`#`, `##`…), whatever level it renders. */
const HEADING_STYLE: Record<number, string> = {
  1: "type-heading-lg mt-6 mb-4",
  2: "type-heading-md mt-5 mb-3",
  3: "type-heading-md mt-4 mb-2",
  4: "type-heading-sm mt-3 mb-2",
};

/** Minimal shape of the HTML tree the heading plugin walks. */
interface HtmlNode {
  type: string;
  tagName?: string;
  properties?: Record<string, unknown>;
  children?: HtmlNode[];
}

/**
 * Fits the headings of the text into the page: the first ones take `firstLevel`
 * and each deeper one goes one level down, so a text that starts at `#` adds no
 * second h1 and one that jumps from `#` to `###` skips no level. The depth
 * written in the text stays in `data-depth`, for the look.
 */
function rehypeHeadingLevels({ firstLevel }: { firstLevel: HeadingLevel }) {
  return (tree: HtmlNode): void => {
    const open: number[] = [];
    const visit = (node: HtmlNode): void => {
      const depth = /^h([1-6])$/.exec(node.tagName ?? "")?.[1];
      if (depth) {
        const written = Number(depth);
        while (open.length > 0 && open[open.length - 1] >= written) open.pop();
        node.tagName = `h${Math.min(6, firstLevel + open.length)}`;
        node.properties = { ...node.properties, dataDepth: written };
        open.push(written);
      }
      node.children?.forEach(visit);
    };
    visit(tree);
  };
}

function MarkdownHeading({
  node,
  children,
  ...props
}: ComponentPropsWithoutRef<"h2"> & { node?: HtmlNode }): ReactElement {
  const Heading = (node?.tagName ?? "h2") as "h2";
  const depth = Number(node?.properties?.dataDepth ?? 2);
  return (
    <Heading
      {...props}
      className={cn("text-foreground first:mt-0", HEADING_STYLE[depth] ?? HEADING_STYLE[4])}
    >
      {children}
    </Heading>
  );
}

const markdownComponents = {
  h2: MarkdownHeading,
  h3: MarkdownHeading,
  h4: MarkdownHeading,
  h5: MarkdownHeading,
  h6: MarkdownHeading,
  p: ({ children, ...props }: ComponentPropsWithoutRef<"p">) => (
    <p className="text-foreground type-body-lg mb-4 leading-relaxed last:mb-0" {...props}>
      {children}
    </p>
  ),
  ul: ({ children, ...props }: ComponentPropsWithoutRef<"ul">) => (
    <ul className="text-foreground mb-4 list-disc space-y-1 pl-6" {...props}>
      {children}
    </ul>
  ),
  ol: ({ children, ...props }: ComponentPropsWithoutRef<"ol">) => (
    <ol className="text-foreground mb-4 list-decimal space-y-1 pl-6" {...props}>
      {children}
    </ol>
  ),
  li: ({ children, ...props }: ComponentPropsWithoutRef<"li">) => (
    <li className="type-body-lg leading-relaxed" {...props}>
      {children}
    </li>
  ),
  blockquote: ({ children, ...props }: ComponentPropsWithoutRef<"blockquote">) => (
    <blockquote
      className="border-primary/30 text-muted-foreground mb-4 border-l-4 pl-4 italic"
      {...props}
    >
      {children}
    </blockquote>
  ),
  hr: (props: ComponentPropsWithoutRef<"hr">) => <hr className="border-border my-6" {...props} />,
  a: ({ href, children, ...props }: ComponentPropsWithoutRef<"a">) => {
    if (!href) {
      return <span {...props}>{children}</span>;
    }

    if (isExternalUrl(href)) {
      return (
        <a
          href={href}
          target="_blank"
          rel="noopener noreferrer"
          className="text-primary underline-offset-2 hover:underline"
          {...props}
        >
          {children}
        </a>
      );
    }

    // Internal link: use Inertia router
    return (
      <a
        href={href}
        onClick={(e) => {
          e.preventDefault();
          router.visit(href);
        }}
        className="text-primary underline-offset-2 hover:underline"
        {...props}
      >
        {children}
      </a>
    );
  },
  pre: ({ children, ...props }: ComponentPropsWithoutRef<"pre">) => {
    const codeText = extractTextContent(children);

    return (
      <div className="group/codeblock relative mb-4">
        <pre
          // design-tokens-ignore: code blocks stay dark in both modes, under the syntax highlight
          className="rounded-medium type-body overflow-x-auto bg-zinc-900 p-4 text-zinc-100 dark:bg-zinc-950"
          {...props}
        >
          <InsidePre.Provider value={true}>{children}</InsidePre.Provider>
        </pre>
        <CodeBlockCopyButton code={codeText} />
      </div>
    );
  },
  code: MarkdownCode,
  table: ({ children, ...props }: ComponentPropsWithoutRef<"table">) => (
    <div className="mb-4 overflow-x-auto">
      <table className="type-body w-full border-collapse" {...props}>
        {children}
      </table>
    </div>
  ),
  th: ({ children, ...props }: ComponentPropsWithoutRef<"th">) => (
    <th className="border-border bg-muted border px-3 py-2 text-left font-bold" {...props}>
      {children}
    </th>
  ),
  td: ({ children, ...props }: ComponentPropsWithoutRef<"td">) => (
    <td className="border-border border px-3 py-2" {...props}>
      {children}
    </td>
  ),
  img: ({ src, alt, ...props }: ComponentPropsWithoutRef<"img">) => (
    <img
      src={src}
      alt={alt ?? ""}
      className="rounded-small mb-4 max-w-full"
      loading="lazy"
      {...props}
    />
  ),
  strong: ({ children, ...props }: ComponentPropsWithoutRef<"strong">) => (
    <strong className="font-bold" {...props}>
      {children}
    </strong>
  ),
};

/* ------------------------------------------------------------------ */
/*  Skeleton                                                          */
/* ------------------------------------------------------------------ */

function MarkdownContentSkeleton(): ReactElement {
  return (
    <div className="max-w-[720px] space-y-3">
      <Skeleton className="h-4 w-full" />
      <Skeleton className="h-4 w-5/6" />
      <Skeleton className="h-4 w-4/6" />
      <Skeleton className="h-4 w-3/4" />
    </div>
  );
}

/* ------------------------------------------------------------------ */
/*  Main component                                                    */
/* ------------------------------------------------------------------ */

export function MarkdownContent({
  content,
  maxHeight,
  isLoading,
  headingLevel,
}: MarkdownContentProps): ReactElement {
  const { t } = useTranslation();
  const firstLevel = useHeadingLevel(headingLevel);

  if (isLoading) {
    return <MarkdownContentSkeleton />;
  }

  // Empty content
  if (!content || content.trim().length === 0) {
    return (
      <div className="max-w-[720px]">
        <p className="text-muted-foreground type-body italic">
          {t("middag.ui.markdown.no_content")}
        </p>
      </div>
    );
  }

  return (
    <div
      className={cn("prose-reset max-w-[720px]", maxHeight && "overflow-y-auto")}
      style={maxHeight ? { maxHeight: `${maxHeight}px` } : undefined}
    >
      <ReactMarkdown
        rehypePlugins={[
          rehypeHighlight,
          [rehypeSanitize, sanitizeSchema],
          [rehypeHeadingLevels, { firstLevel }],
        ]}
        // eslint-disable-next-line @typescript-eslint/no-explicit-any -- react-markdown components typing
        components={markdownComponents as any}
      >
        {content}
      </ReactMarkdown>
    </div>
  );
}
