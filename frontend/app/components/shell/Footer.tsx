import { useTranslations } from "next-intl";
import { InstallLink } from "@/app/components/install/InstallLink";
import { Status } from "@/app/components/ui/Badge";
import { Link } from "@/i18n/navigation";
import { backendUrl } from "@/lib/backend";
import { DISCORD_URL, KOFI_URL, SOCIAL_LINKS } from "@/lib/site";
import { DiscordIcon, InstagramIcon, KofiIcon, TikTokIcon, XIcon, YouTubeIcon } from "./icons";
import { COMMUNITY_NAV, DATABASE_NAV } from "./nav";
import { useShellStrings } from "./strings";

const SOCIAL_ICON = { X: XIcon, Instagram: InstagramIcon, TikTok: TikTokIcon, YouTube: YouTubeIcon };
const FOOTER_SECTIONS = DATABASE_NAV.filter((item) =>
  (["neighbors", "gallery", "furniture", "recipes", "starsea"] as const).some((key) => key === item.key),
);
const POPULAR_GUIDES = [
  { href: "/guides/luca-arbor-levels", label: "footerArbor" },
  { href: "/guides/vignettes", label: "footerVignettes" },
  { href: "/guides/redeem-codes", label: "footerCodes" },
] as const;

export default function Footer() {
  const t = useTranslations();
  const s = useShellStrings();
  const linkLook = "link inline-flex min-h-11 items-center gap-1.5 sm:min-h-9";
  const heading = "mb-1 font-display text-small font-extrabold text-ink";
  return (
    <footer className="container-page flex flex-col gap-6 pt-10 pb-24 text-fine text-muted">
      <div className="grid grid-cols-2 gap-x-6 gap-y-6 px-1 sm:grid-cols-[2fr_1fr_1fr_1fr]">
        <nav aria-labelledby="footer-explore" className="col-span-2 sm:col-span-1">
          <h2 id="footer-explore" className={heading}>
            {t("shell.footerExplore")}
          </h2>
          <ul className="columns-2 gap-x-6 sm:columns-2 lg:columns-3">
            {[...FOOTER_SECTIONS, ...COMMUNITY_NAV].map((item) => (
              <li key={item.key}>
                <Link href={item.href} className={linkLook}>
                  {t(`nav.${item.key}`)}
                </Link>
              </li>
            ))}
          </ul>
        </nav>
        <nav aria-labelledby="footer-guides">
          <h2 id="footer-guides" className={heading}>
            {t("shell.footerGuides")}
          </h2>
          <ul>
            {POPULAR_GUIDES.map((guide) => (
              <li key={guide.href}>
                <Link href={guide.href} className={linkLook}>
                  {t(`shell.${guide.label}`)}
                </Link>
              </li>
            ))}
          </ul>
        </nav>
        <nav aria-labelledby="footer-site">
          <h2 id="footer-site" className={heading}>
            {s.footerNav}
          </h2>
          <ul>
            {(["about", "developers", "privacy"] as const).map((key) => (
              <li key={key}>
                <Link href={`/${key}`} className={linkLook}>
                  {t(`site.${key}`)}
                </Link>
              </li>
            ))}
            <li className="empty:hidden">
              <InstallLink className={linkLook} />
            </li>
          </ul>
        </nav>
        <section aria-labelledby="footer-community" className="col-span-2 sm:col-span-1">
          <h2 id="footer-community" className={heading}>
            {t("shell.footerCommunity")}
          </h2>
          <ul>
            <li>
              <a href={DISCORD_URL} target="_blank" rel="noopener" className={linkLook}>
                <DiscordIcon className="size-4" />
                {t("shell.footerDiscord")}
              </a>
            </li>
            <li>
              <a href={KOFI_URL} target="_blank" rel="noopener" className={linkLook}>
                <KofiIcon className="size-4" />
                {t("shell.footerKofi")}
              </a>
            </li>
          </ul>
          <ul aria-label={t("shell.footerSocial")} className="mt-2 flex flex-wrap items-center gap-2">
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
        </section>
      </div>
      <div className="flex flex-col items-center gap-2 border-t-2 border-rule pt-5 text-center">
        <p className="max-w-measure" data-nosnippet>{t("site.disclaimer")}</p>
        {!backendUrl() && <Status kind="sample">{t("site.sampleDataNotice")}</Status>}
      </div>
    </footer>
  );
}
