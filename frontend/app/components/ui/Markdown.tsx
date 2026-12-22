import { currentPath } from "@/lib/moved-routes";
import { isValidElement, type ReactNode } from "react";
import ReactMarkdown from "react-markdown";
import remarkGfm from "remark-gfm";
import { Link } from "@/i18n/navigation";
import { cn } from "@/lib/cn";
import { guideImageSrc, headingId, isInternalHref, isSafeHref, splitIdMarker } from "@/lib/markdown";
import { parsePlots } from "@/lib/plots";
import { rehypeTableLabels } from "@/lib/table-labels";
import { CopyCodeButton } from "./CopyCodeButton";
import { GuideImage } from "./GuideImage";
import { PlotGrid } from "./PlotGrid";
import { TableFrame } from "./TableFrame";

function textOf(node: ReactNode): string {
  if (typeof node === "string" || typeof node === "number") return String(node);
  if (Array.isArray(node)) return node.map(textOf).join("");
  if (isValidElement<{ children?: ReactNode }>(node)) return textOf(node.props.children);
  return "";
}

function withoutMarker(node: ReactNode): ReactNode {
  if (typeof node === "string") return splitIdMarker(node).text;
  if (Array.isArray(node) && node.length > 0) return [...node.slice(0, -1), withoutMarker(node[node.length - 1])];
  return node;
}

function Heading({ as: Tag, anchored, children }: { as: "h2" | "h3"; anchored: boolean; children?: ReactNode }) {
  const marker = splitIdMarker(textOf(children));
  const shown = marker.text === textOf(children) ? children : withoutMarker(children);
  const id = marker.id ?? (anchored ? headingId(marker.text) : undefined);
  return <Tag id={id}>{shown}</Tag>;
}

const PLOTS_LANGUAGE = "language-plots";

function languageOf(node: ReactNode): string {
  if (!isValidElement<{ className?: string }>(node)) return "";
  return node.props.className ?? "";
}

function CodeBlock({ children }: { children?: ReactNode }) {
  const text = textOf(children).replace(/\n$/, "");
  const plots = languageOf(children).includes(PLOTS_LANGUAGE) ? parsePlots(text) : null;
  if (plots) return <PlotGrid plots={plots} />;
  return (
    <div className="flex items-start gap-2">
      <pre className="min-w-0 flex-1">{children}</pre>
      <CopyCodeButton text={text} />
    </div>
  );
}

function movedHref(href: string): string {
  const at = href.search(/[?#]/);
  return at < 0 ? currentPath(href) : `${currentPath(href.slice(0, at))}${href.slice(at)}`;
}

function Anchor({ href = "", children }: { href?: string; children?: ReactNode }) {
  if (!isSafeHref(href)) return <span>{children}</span>;
  if (isInternalHref(href)) {
    return (
      <Link href={movedHref(href)} className="link">
        {children}
      </Link>
    );
  }
  if (href.startsWith("#")) {
    return (
      <a href={href} className="link">
        {children}
      </a>
    );
  }
  return (
    <a href={href} target="_blank" rel="noopener nofollow ugc" className="link">
      {children}
    </a>
  );
}

export function Markdown({ children, className }: { children: string; className?: string }) {
  return (
    <div className={cn("prose-wiki", className)}>
      <ReactMarkdown
        remarkPlugins={[remarkGfm]}
        rehypePlugins={[rehypeTableLabels]}
        components={{
          h1: ({ children }) => <Heading as="h2" anchored>{children}</Heading>,
          h2: ({ children }) => <Heading as="h2" anchored>{children}</Heading>,
          h3: ({ children }) => <Heading as="h3" anchored={false}>{children}</Heading>,
          h4: ({ children }) => <Heading as="h3" anchored={false}>{children}</Heading>,
          h5: ({ children }) => <Heading as="h3" anchored={false}>{children}</Heading>,
          h6: ({ children }) => <Heading as="h3" anchored={false}>{children}</Heading>,
          pre: ({ children }) => <CodeBlock>{children}</CodeBlock>,
          a: ({ href, children }) => <Anchor href={href}>{children}</Anchor>,
          img: ({ src, alt }) => {
            if (typeof src !== "string") return null;
            const own = guideImageSrc(src);
            if (!own) return <Anchor href={src}>{alt || src}</Anchor>;
            return <GuideImage src={own} alt={alt ?? ""} />;
          },
          table: ({ children, node }) => (
            <TableFrame
              rows={Number(node?.properties?.dataRows ?? 0)}
              stack={node?.properties?.dataStack !== undefined}
            >
              {children}
            </TableFrame>
          ),
        }}
      >
        {children}
      </ReactMarkdown>
    </div>
  );
}
