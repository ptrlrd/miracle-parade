import { getTranslations } from "next-intl/server";
import { ArrowRight, ChevronDown, Shirt } from "lucide-react";
import { LeafHeading } from "@/app/components/ui";
import { Link } from "@/i18n/navigation";

const QUESTIONS = [
  ["q1", "a1"],
  ["q2", "a2"],
  ["q3", "a3"],
] as const;

export async function StudioSeo({ pieces, sets, lead }: { pieces: number; sets: number; lead: string }) {
  const t = await getTranslations("studio.seo");
  return (
    <section aria-labelledby="studio-about" className="grid gap-x-8 gap-y-6 border-t-4 border-dotted border-line pt-5 lg:grid-cols-[minmax(0,1.1fr)_minmax(0,1fr)]">
      <div className="min-w-0">
        <LeafHeading title={t("heading")} id="studio-about" variant="panel" tone="clothing" icon={Shirt} />
        <p className="max-w-[68ch] text-small sm:text-base">{lead}</p>
        <p className="mt-2.5 max-w-[68ch] text-small sm:text-base">{t("intro", { pieces, sets })}</p>
        <p className="mt-3 flex flex-wrap gap-x-5 gap-y-2 text-small">
          <Link href="/clothing" className="link inline-flex items-center gap-1">
            {t("clothingLink")}
            <ArrowRight aria-hidden className="size-3.5" strokeWidth={2.5} />
          </Link>
          <Link href="/outfit-sets" className="link inline-flex items-center gap-1">
            {t("setsLink")}
            <ArrowRight aria-hidden className="size-3.5" strokeWidth={2.5} />
          </Link>
        </p>
      </div>
      <div className="min-w-0">
        <h3 className="mb-2 text-subhead">{t("faqHeading")}</h3>
        <div className="flex flex-col gap-2">
          {QUESTIONS.map(([question, answer]) => (
            <details key={question} className="group rounded-tile bg-panel">
              <summary className="flex min-h-12 cursor-pointer list-none items-center gap-3 px-4 py-2.5 font-display text-small font-extrabold [&::-webkit-details-marker]:hidden">
                <span className="min-w-0 flex-1">{t(question)}</span>
                <ChevronDown
                  aria-hidden
                  className="size-4 flex-none transition-transform duration-200 group-open:rotate-180"
                  strokeWidth={2.75}
                />
              </summary>
              <p className="px-4 pb-3.5 text-small">{t(answer)}</p>
            </details>
          ))}
        </div>
      </div>
    </section>
  );
}
