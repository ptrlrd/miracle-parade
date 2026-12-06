import type { ReactNode } from "react";
import { useTranslations } from "next-intl";
import { buttonClasses, LeafHeading } from "@/app/components/ui";
import { Link } from "@/i18n/navigation";
import { Icon } from "./icons";
import { DATABASE_NAV } from "./nav";
import { useShellStrings } from "./strings";

export interface PlannedItem {
  title: string;
  body: string;
}

interface StubPageProps {
  title: string;
  lead: string;
  empty?: string;
  children?: ReactNode;
  planned: PlannedItem[];
}

export default function StubPage({ title, lead, empty, children, planned }: StubPageProps) {
  const t = useTranslations("nav");
  const p = useTranslations("plate");
  const s = useShellStrings();
  return (
    <div className="container-page pt-5 sm:pt-8">
      <div className="sheet p-4 sm:p-[1.625rem]">
        <header className="max-w-[68ch]">
          <h1>{title}</h1>
          <p className="mt-3 text-lead">{lead}</p>
          {empty && (
            <p className="mt-4 rounded-ctl border-l-8 border-action bg-note px-3.5 py-2.5 text-small font-bold">
              {empty}
            </p>
          )}
        </header>

        {children}

        <section aria-labelledby="planned-heading" className="mt-8">
          <LeafHeading id="planned-heading" title={s.planned} tone="starsea" variant="article" />
          <ul className="grid gap-3 md:grid-cols-3">
            {planned.map((item) => (
              <li key={item.title} className="panel flex flex-col items-start gap-1.5">
                <span className="rounded-tag border-2 border-dashed border-rule-strong px-1.5 text-micro leading-5 font-bold text-muted">
                  {p("planned")}
                </span>
                <h3>{item.title}</h3>
                <p className="text-small">{item.body}</p>
              </li>
            ))}
          </ul>
        </section>

        <section aria-labelledby="meanwhile-heading" className="mt-8">
          <LeafHeading id="meanwhile-heading" title={s.browseDatabase} variant="article" />
          <ul className="flex flex-wrap gap-2">
            {DATABASE_NAV.map((item) => (
              <li key={item.key}>
                <Link href={item.href} className={buttonClasses({ variant: "secondary" })}>
                  <Icon name={item.key} className="size-[1.125rem]" />
                  {t(item.key)}
                </Link>
              </li>
            ))}
          </ul>
        </section>
      </div>
    </div>
  );
}
