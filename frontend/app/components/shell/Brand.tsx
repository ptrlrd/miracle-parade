import { SITE_ICON_ON_DARK } from "@/lib/site";
import { useTranslations } from "next-intl";
import { Link } from "@/i18n/navigation";
import { cn } from "@/lib/cn";

export default function Brand({ className }: { className?: string }) {
  const t = useTranslations("site");
  return (
    <Link
      href="/"
      className={cn(
        "inline-flex min-w-0 items-center sm:shrink-0 gap-[0.42em] rounded-full pr-1 font-display text-subhead leading-none font-extrabold whitespace-nowrap text-sheet xl:text-headline",
        className,
      )}
    >
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img src={SITE_ICON_ON_DARK} alt="" className="size-7 flex-none object-contain xl:size-8" />
      <span className="truncate max-[22.4rem]:sr-only max-[24.25rem]:group-has-[#ask-dock>*]/bar:sr-only">{t("name")}</span>
    </Link>
  );
}
