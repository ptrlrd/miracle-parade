import { getLocale, getTranslations } from "next-intl/server";
import { BannerArt } from "@/app/components/ui/BannerArt";
import type { Locale } from "@/i18n/locales";
import { Link } from "@/i18n/navigation";
import { listEntities } from "@/lib/api";
import { cn } from "@/lib/cn";
import { localize } from "@/lib/localize";
import type { Banner, BannerStatus } from "@/types/game-data";

const SHOWN_STATUSES: BannerStatus[] = ["current", "permanent"];

const GRID: Record<string, string> = {
  current: "grid-cols-1 sm:grid-cols-2 lg:grid-cols-3",
  permanent: "grid-cols-2 sm:grid-cols-3 lg:grid-cols-4",
};

export async function showcasesEveryBanner(): Promise<boolean> {
  const banners = await listEntities("banner");
  return banners.length > 0 && banners.every((banner) => banner.icon && SHOWN_STATUSES.includes(banner.status));
}

export async function BannerShowcase() {
  const [t, locale, banners] = await Promise.all([
    getTranslations(),
    getLocale() as Promise<Locale>,
    listEntities("banner"),
  ]);
  const groups = SHOWN_STATUSES.map((status) => ({
    status,
    banners: banners.filter(
      (banner): banner is Banner & { icon: string } =>
        Boolean(banner.icon) && banner.status === status,
    ),
  })).filter((group) => group.banners.length > 0);
  if (groups.length === 0) return null;
  return (
    <div className="flex flex-col gap-5">
      {groups.map(({ status, banners: shown }) => (
        <section key={status} aria-labelledby={`banners-${status}`}>
          <h2 id={`banners-${status}`} className="mb-2.5 text-lg">
            {t(`bannerStatus.${status}`)}
          </h2>
          <ul className={cn("grid gap-3", GRID[status])}>
            {shown.map((banner, index) => {
              const name = localize(banner.name, locale);
              return (
                <li key={banner.id}>
                  <Link
                    href={`/starsea-call/${banner.slug}`}
                    className="group relative block overflow-hidden rounded-xl focus-visible:outline-2"
                  >
                    <BannerArt
                      src={banner.icon}
                      alt=""
                      priority={status === "current" && index < 3}
                      className="transition-transform duration-300 group-hover:scale-[1.03]"
                    />
                    <span className="absolute inset-x-0 bottom-0 bg-linear-to-t from-scrim to-transparent px-3 pt-8 pb-2.5 font-semibold text-snow">
                      {name}
                    </span>
                  </Link>
                </li>
              );
            })}
          </ul>
        </section>
      ))}
    </div>
  );
}
