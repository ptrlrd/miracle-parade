import { useTranslations } from "next-intl";
import { InstallLink } from "@/app/components/install/InstallLink";
import { Status } from "@/app/components/ui/Badge";
import { Link } from "@/i18n/navigation";
import { backendUrl } from "@/lib/backend";
import { DISCORD_URL, KOFI_URL, SOCIAL_LINKS } from "@/lib/site";
import { DiscordIcon, InstagramIcon, KofiIcon, TikTokIcon, XIcon, YouTubeIcon } from "./icons";
import { COMMUNITY_NAV } from "./nav";
import { useShellStrings } from "./strings";

const SOCIAL_ICON = { X: XIcon, Instagram: InstagramIcon, TikTok: TikTokIcon, YouTube: YouTubeIcon };
const POPULAR_GUIDES = [
  { href: "/guides/luca-arbor-levels", label: "footerArbor" },
  { href: "/guides/vignettes", label: "footerVignettes" },
  { href: "/guides/redeem-codes", label: "footerCodes" },
] as const;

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
      <nav aria-label={t("shell.footerGuides")}>
        <ul className="flex flex-wrap justify-center gap-x-5 gap-y-1">
          {POPULAR_GUIDES.map((guide) => (
            <li key={guide.href}>
              <Link href={guide.href} className="link inline-flex min-h-9 items-center">
                {t(`shell.${guide.label}`)}
              </Link>
            </li>
          ))}
        </ul>
      </nav>
      <ul aria-label={t("shell.footerSocial")} className="mt-1 flex items-center justify-center gap-3">
        {SOCIAL_LINKS.map((link) => {
          const Glyph = SOCIAL_ICON[link.network];
          return (
            <li key={link.network}>
              <a
                href={link.href}
                target="_blank"
                rel="noopener me"
                aria-label={t("shell.footerSocialOn", { network: link.network })}
                title={t("shell.footerSocialOn", { network: link.network })}
                className="flex size-11 items-center justify-center rounded-full border-2 border-rule-strong bg-raise text-ink transition-[background-color,border-color,color,translate] duration-150 ease-out hover:-translate-y-0.5 hover:border-action-press hover:bg-action hover:text-action-ink focus-visible:border-action-press focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus motion-reduce:hover:translate-y-0"
              >
                <Glyph className="size-5" />
              </a>
            </li>
          );
        })}
      </ul>
    </footer>
  );
}
