import { isValidElement, type ReactNode } from "react";
import ReactMarkdown from "react-markdown";
import remarkGfm from "remark-gfm";
import { Link } from "@/i18n/navigation";
import { cn } from "@/lib/cn";
import { CopyCodeButton } from "./CopyCodeButton";
import { headingId } from "@/lib/markdown";

function textOf(node: ReactNode): string {
  if (typeof node === "string" || typeof node === "number") return String(node);
  if (Array.isArray(node)) return node.map(textOf).join("");
  if (isValidElement<{ children?: ReactNode }>(node)) return textOf(node.props.children);
  return "";
}

function CodeBlock({ children }: { children?: ReactNode }) {
  return (
    <div className="flex items-start gap-2">
      <pre className="min-w-0 flex-1">{children}</pre>
      <CopyCodeButton text={textOf(children).replace(/\n$/, "")} />
    </div>
  );
}

function Anchor({ href = "", children }: { href?: string; children?: ReactNode }) {
  if (href.startsWith("/") && !href.startsWith("//")) {
    return (
      <Link href={href} className="link">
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
        components={{
          h1: ({ children }) => <h2 id={headingId(textOf(children))}>{children}</h2>,
          h2: ({ children }) => <h2 id={headingId(textOf(children))}>{children}</h2>,
          h3: ({ children }) => <h3>{children}</h3>,
          h4: ({ children }) => <h3>{children}</h3>,
          h5: ({ children }) => <h3>{children}</h3>,
          h6: ({ children }) => <h3>{children}</h3>,
          pre: ({ children }) => <CodeBlock>{children}</CodeBlock>,
          a: ({ href, children }) => <Anchor href={href}>{children}</Anchor>,
          img: ({ src, alt }) =>
            typeof src === "string" ? <Anchor href={src}>{alt || src}</Anchor> : null,
          table: ({ children }) => (
            <div className="overflow-x-auto rounded-ctl">
              <table className="wiki-table">{children}</table>
            </div>
          ),
        }}
      >
        {children}
      </ReactMarkdown>
    </div>
  );
}
