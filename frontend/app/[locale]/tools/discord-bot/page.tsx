import type { Metadata } from "next";
import { PageBand, PageBody } from "@/app/components/shell/PageBand";
import { getTranslations } from "next-intl/server";
import { PageData } from "@/app/components/server/PageData";
import { CopyText, LeafHeading, buttonClasses } from "@/app/components/ui";
import { Link } from "@/i18n/navigation";
import { pageMetadata } from "@/lib/seo";
import { DISCORD_URL, MOBAI_DASHBOARD_URL, MOBAI_INVITE_URL } from "@/lib/site";
import { SharePage } from "@/app/components/share/SharePage";

type Command = { key: string; text: string };

const named = (keys: readonly string[]): Command[] => keys.map((key) => ({ key, text: `/${key}` }));

const LOOKUPS = named([
  "lookup",
  "neighbor",
  "creature",
  "item",
  "furniture",
  "clothing",
  "recipe",
  "guide",
  "currency",
]);
const MARKET: Command[] = [
  { key: "marketBrowse", text: "/market browse" },
  { key: "marketList", text: "/market list" },
  { key: "marketAlert", text: "/market alert" },
  { key: "marketCrops", text: "/market crops" },
];
const TIMELY = named(["collection", "catchnow", "birthdays", "codes", "reset", "news", "help", "newschannel"]);
const EXTRAS = ["official", "moderation", "community"] as const;

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("discordBot");
  return pageMetadata("/tools/discord-bot", { title: t("pageTitle"), description: t("lead") });
}

function CommandList({
  commands,
  describe,
  copyLabel,
}: {
  commands: Command[];
  describe: (key: string) => string;
  copyLabel: (command: string) => string;
}) {
  return (
    <dl className="mt-2">
      {commands.map(({ key, text }) => (
        <div
          key={key}
          className="flex flex-col items-start gap-1 border-b border-rule py-2 sm:flex-row sm:items-center sm:gap-4"
        >
          <dt className="shrink-0 sm:w-44">
            <CopyText text={text} label={copyLabel(text)} />
          </dt>
          <dd className="min-w-0 text-small">{describe(key)}</dd>
        </div>
      ))}
    </dl>
  );
}

export default async function DiscordBotPage() {
  const t = await getTranslations();
  const commandText = await getTranslations("discordBot.commands");
  const describe = (key: string) => commandText(key as Parameters<typeof commandText>[0]);
  const copyLabel = (command: string) => t("discordBot.copyCommand", { command });

  return (
    <>
      <PageData
        href="/tools/discord-bot"
        titleKey="discordBot.pageTitle"
        descriptionKey="discordBot.lead"
        kind="WebApplication"
        parent={{ href: "/tools", nameKey: "toolsPage.title" }}
      />
      <PageBand
        crumb={{ href: "/tools", label: t("nav.tools") }}
        title={t("discordBot.title")}
        lead={t("discordBot.lead")}
        actions={<SharePage title={t("discordBot.title")} />}
      >
        <div className="mt-4 flex flex-wrap gap-2.5">
          <a href={MOBAI_INVITE_URL} target="_blank" rel="noopener noreferrer" className={buttonClasses()}>
            {t("discordBot.add")}
          </a>
          <a
            href={DISCORD_URL}
            target="_blank"
            rel="noopener noreferrer"
            className={buttonClasses({ variant: "secondary" })}
          >
            {t("discordBot.join")}
          </a>
          <a
            href={MOBAI_DASHBOARD_URL}
            target="_blank"
            rel="noopener noreferrer"
            className={buttonClasses({ variant: "secondary" })}
          >
            {t("discordBot.dashboard")}
          </a>
        </div>
        <p className="mt-2 max-w-measure text-fine text-muted">{t("discordBot.addNote")}</p>
      </PageBand>
      <PageBody>
        <section className="panel">
          <LeafHeading title={t("discordBot.lookupsTitle")} className="mb-1" />
          <p className="mt-1 max-w-measure text-small">{t("discordBot.lookupsLead")}</p>
          <CommandList commands={LOOKUPS} describe={describe} copyLabel={copyLabel} />
        </section>

        <section className="panel">
          <LeafHeading title={t("discordBot.marketTitle")} className="mb-1" />
          <p className="mt-1 max-w-measure text-small">
            {t.rich("discordBot.marketLead", {
              market: (chunks) => (
                <Link href="/market" className="link">
                  {chunks}
                </Link>
              ),
            })}
          </p>
          <CommandList commands={MARKET} describe={describe} copyLabel={copyLabel} />
        </section>

        <section className="panel">
          <LeafHeading title={t("discordBot.timelyTitle")} className="mb-1" />
          <CommandList commands={TIMELY} describe={describe} copyLabel={copyLabel} />
        </section>

        <section className="panel">
          <LeafHeading title={t("discordBot.extrasTitle")} className="mb-1" />
          <ul className="mt-2 flex max-w-measure list-disc flex-col gap-1.5 pl-5 text-small">
            {EXTRAS.map((key) => (
              <li key={key}>{t(`discordBot.extras.${key}`)}</li>
            ))}
          </ul>
        </section>

        <p className="max-w-measure text-fine text-muted">{t("discordBot.unofficial")}</p>
      </PageBody>
    </>
  );
}
