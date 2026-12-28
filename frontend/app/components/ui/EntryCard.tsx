import type { ComponentProps, CSSProperties, ReactNode } from "react";
import { Link } from "@/i18n/navigation";
import { cn } from "@/lib/cn";
import { TONE_CLASS, type LeafTone } from "./section";

export interface EntryCardProps {
  href: string;
  title: ReactNode;
  titleLang?: string;
  kicker?: ReactNode;
  description?: ReactNode;
  descriptionLang?: string;
  meta?: ReactNode;
  hero?: ReactNode;
  tone?: LeafTone;
  phone?: "row" | "stack";
  plainHref?: boolean;
  descriptionLines?: number;
  as?: "h2" | "h3";
  linkProps?: Pick<ComponentProps<"a">, "onPointerEnter" | "onPointerLeave" | "onFocus" | "onBlur"> & {
    "data-browse-main"?: string;
  };
  className?: string;
}

export function EntryCard({
  href,
  title,
  titleLang,
  kicker,
  description,
  descriptionLang,
  meta,
  hero,
  tone = "items",
  phone = "stack",
  plainHref = false,
  descriptionLines = 2,
  as: Heading = "h3",
  linkProps,
  className,
}: EntryCardProps) {
  return (
    <article
      className={cn("entry-card", TONE_CLASS[tone], className)}
      data-phone={phone}
      data-hero={hero ? "" : undefined}
      style={{ "--text-lines": descriptionLines } as CSSProperties}
    >
      {hero && <div className="entry-card-hero">{hero}</div>}
      <div className="entry-card-body">
        {kicker && <p className="entry-card-kicker">{kicker}</p>}
        <Heading className="entry-card-title">
          {plainHref ? (
            <a href={href} className="entry-card-link" lang={titleLang}>
              {title}
            </a>
          ) : (
            <Link href={href} {...linkProps} className="entry-card-link" lang={titleLang}>
              {title}
            </Link>
          )}
        </Heading>
        {description && (
          <p className="entry-card-text" lang={descriptionLang}>
            {description}
          </p>
        )}
        {meta && <p className="entry-card-meta">{meta}</p>}
      </div>
    </article>
  );
}

export function EntryPicture({ src, alt = "" }: { src: string; alt?: string }) {
  return (
    // eslint-disable-next-line @next/next/no-img-element
    <img
      src={src}
      alt={alt}
      width={640}
      height={360}
      loading="lazy"
      decoding="async"
      className="entry-card-picture"
    />
  );
}

export function EntryTag({ children }: { children: ReactNode }) {
  return (
    <span className="inline-flex rounded-tag border border-line-strong px-2 text-fine leading-5 font-bold text-ink">
      {children}
    </span>
  );
}
