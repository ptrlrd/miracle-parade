import type { Metadata } from "next";
import { PageBand, PageBody } from "@/app/components/shell/PageBand";
import type { ReactNode } from "react";
import { getLocale, getTranslations } from "next-intl/server";
import { PageData } from "@/app/components/server/PageData";
import { CopyText, LeafHeading, buttonClasses } from "@/app/components/ui";
import type { Locale } from "@/i18n/locales";
import { Link, getPathname } from "@/i18n/navigation";
import { PARTNER_SITE } from "@/lib/planet-scan";
import { HOYOLAB_PATH } from "@/lib/private-paths";
import { pageMetadata } from "@/lib/seo";
import { DISCORD_URL, MOBAI_DASHBOARD_URL, MOBAI_INVITE_URL } from "@/lib/site";
import { SharePage } from "@/app/components/share/SharePage";

type Command = { key: string; text: string };

const named = (keys: readonly string[]): Command[] => keys.map((key) => ({ key, text: `/${key}` }));

const BENEFITS = ["checkin", "codes", "market", "passport", "answers", "reminders"] as const;
const HOYOLAB: Command[] = [
  { key: "hoyolabLink", text: "/hoyolab link" },
  { key: "hoyolabStatus", text: "/hoyolab status" },
  { key: "hoyolabCheckin", text: "/hoyolab checkin" },
  { key: "hoyolabRedeem", text: "/hoyolab redeem" },
  { key: "hoyolabAuto", text: "/hoyolab auto" },
  { key: "hoyolabNotify", text: "/hoyolab notify" },
  { key: "hoyolabUnlink", text: "/hoyolab unlink" },
];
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
const ASK = named(["ask"]);
const MARKET: Command[] = [
  { key: "marketCrops", text: "/market crops" },
  { key: "marketBrowse", text: "/market browse" },
  { key: "marketList", text: "/market list" },
  { key: "marketScan", text: "/market scan" },
  { key: "marketAlertAdd", text: "/market alert add" },
  { key: "marketAlertList", text: "/market alert list" },
  { key: "marketAlertRemove", text: "/market alert remove" },
];
const TIMELY = named(["collection", "catchnow", "birthdays", "codes", "reset", "news", "help", "newschannel"]);
const PROFILE: Command[] = [
  { key: "profileView", text: "/profile view" },
  { key: "profileEdit", text: "/profile edit" },
  { key: "profileUid", text: "/profile uid" },
  { key: "profileShare", text: "/profile share" },
];
const REMINDERS: Command[] = [
  { key: "remindView", text: "/remind view" },
  { key: "remindOn", text: "/remind on" },
  { key: "remindOff", text: "/remind off" },
  { key: "remindMe", text: "/remind me" },
  { key: "reminders", text: "/reminders" },
  { key: "remindCancel", text: "/remind_cancel" },
];
const BLUEPRINTS: Command[] = [
  { key: "blueprintSearch", text: "/blueprint search" },
  { key: "blueprintShow", text: "/blueprint show" },
];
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
          <dt className="shrink-0 sm:w-60">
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
  const locale = (await getLocale()) as Locale;
  const commandText = await getTranslations("discordBot.commands");
  const describe = (key: string) => commandText(key as Parameters<typeof commandText>[0]);
  const internal = (href: string) =>
    function InternalLink(chunks: ReactNode) {
      return (
        <Link href={href} className="link">
          {chunks}
        </Link>
      );
    };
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
          <LeafHeading title={t("discordBot.benefitsTitle")} className="mb-1" />
          <ul className="mt-2 flex max-w-measure list-disc flex-col gap-1.5 pl-5 text-small">
            {BENEFITS.map((key) => (
              <li key={key}>{t(`discordBot.benefits.${key}`)}</li>
            ))}
          </ul>
        </section>

        <section className="panel">
          <LeafHeading title={t("discordBot.hoyolabTitle")} className="mb-1" />
          <p className="mt-1 max-w-measure text-small">
            {t.rich("discordBot.hoyolabLead", {
              setup: (chunks) => (
                <a href={getPathname({ href: HOYOLAB_PATH, locale })} className="link">
                  {chunks}
                </a>
              ),
            })}
          </p>
          <p className="mt-2 max-w-measure text-small">
            {t.rich("discordBot.hoyolabSafety", { privacy: internal("/privacy#hoyolab") })}
          </p>
          <CommandList commands={HOYOLAB} describe={describe} copyLabel={copyLabel} />
        </section>

        <section className="panel">
          <LeafHeading title={t("discordBot.lookupsTitle")} className="mb-1" />
          <p className="mt-1 max-w-measure text-small">{t("discordBot.lookupsLead")}</p>
          <CommandList commands={LOOKUPS} describe={describe} copyLabel={copyLabel} />
        </section>

        <section className="panel">
          <LeafHeading title={t("discordBot.askTitle")} className="mb-1" />
          <CommandList commands={ASK} describe={describe} copyLabel={copyLabel} />
        </section>

        <section className="panel">
          <LeafHeading title={t("discordBot.marketTitle")} className="mb-1" />
          <p className="mt-1 max-w-measure text-small">
            {t.rich("discordBot.marketLead", {
              market: internal("/market"),
            })}
          </p>
          <CommandList commands={MARKET} describe={describe} copyLabel={copyLabel} />
          <p className="mt-2 text-fine text-muted">
            {t.rich("marketBoard.planetScan.credit", {
              link: (chunks) => (
                <a href={PARTNER_SITE} target="_blank" rel="noopener" className="link max-sm:py-3.5">
                  {chunks}
                </a>
              ),
            })}
          </p>
        </section>

        <section className="panel">
          <LeafHeading title={t("discordBot.timelyTitle")} className="mb-1" />
          <CommandList commands={TIMELY} describe={describe} copyLabel={copyLabel} />
        </section>

        <section className="panel">
          <LeafHeading title={t("discordBot.profileTitle")} className="mb-1" />
          <p className="mt-1 max-w-measure text-small">{t("discordBot.profileLead")}</p>
          <CommandList commands={PROFILE} describe={describe} copyLabel={copyLabel} />
        </section>

        <section className="panel">
          <LeafHeading title={t("discordBot.remindersTitle")} className="mb-1" />
          <p className="mt-1 max-w-measure text-small">{t("discordBot.remindersLead")}</p>
          <CommandList commands={REMINDERS} describe={describe} copyLabel={copyLabel} />
        </section>

        <section className="panel">
          <LeafHeading title={t("discordBot.blueprintsTitle")} className="mb-1" />
          <p className="mt-1 max-w-measure text-small">
            {t.rich("discordBot.blueprintsLead", { library: internal("/minicorner") })}
          </p>
          <CommandList commands={BLUEPRINTS} describe={describe} copyLabel={copyLabel} />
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
