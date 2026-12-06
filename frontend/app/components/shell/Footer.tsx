import { useTranslations } from "next-intl";
import { InstallLink } from "@/app/components/install/InstallLink";
import { Status } from "@/app/components/ui/Badge";
import { Link } from "@/i18n/navigation";
import { backendUrl } from "@/lib/backend";
import { DISCORD_URL, KOFI_URL } from "@/lib/site";
import { DiscordIcon, KofiIcon } from "./icons";
import { COMMUNITY_NAV } from "./nav";
import { useShellStrings } from "./strings";

export default function Footer() {
  const t = useTranslations();
  const s = useShellStrings();
  return (
    <footer className="container-page flex flex-col items-center gap-3 pt-8 pb-10 text-center text-fine text-muted">
      <p className="max-w-[62ch]">{t("site.disclaimer")}</p>
      {!backendUrl() && <Status kind="sample">{t("site.sampleDataNotice")}</Status>}
      <nav aria-label={s.footerNav}>
        <ul className="flex flex-wrap justify-center gap-x-5 gap-y-1">
          {COMMUNITY_NAV.map((item) => (
            <li key={item.key}>
              <Link href={item.href} className="link inline-flex min-h-9 items-center">
                {t(`nav.${item.key}`)}
              </Link>
            </li>
          ))}
          {(["about", "developers", "privacy"] as const).map((key) => (
            <li key={key}>
              <Link href={`/${key}`} className="link inline-flex min-h-9 items-center">
                {t(`site.${key}`)}
              </Link>
            </li>
          ))}
          <li>
            <a
              href={DISCORD_URL}
              target="_blank"
              rel="noopener"
              className="link inline-flex min-h-9 items-center gap-1.5"
            >
              <DiscordIcon className="size-4" />
              {t("shell.footerDiscord")}
            </a>
          </li>
          <li>
            <a
              href={KOFI_URL}
              target="_blank"
              rel="noopener"
              className="link inline-flex min-h-9 items-center gap-1.5"
            >
              <KofiIcon className="size-4" />
              {t("shell.footerKofi")}
            </a>
          </li>
          <li className="empty:hidden">
            <InstallLink className="link inline-flex min-h-9 items-center" />
          </li>
        </ul>
      </nav>
    </footer>
  );
}
