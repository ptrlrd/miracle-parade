import { useTranslations } from "next-intl";
import { Link } from "@/i18n/navigation";
import { cn } from "@/lib/cn";

export default function Brand({ className }: { className?: string }) {
  const t = useTranslations("site");
  return (
    <Link
      href="/"
      className={cn(
        "inline-flex min-h-11 min-w-0 items-center pr-1 font-display text-subhead leading-none font-semibold tracking-tight whitespace-nowrap text-ink no-underline hover:bg-transparent! sm:shrink-0 xl:text-headline",
        className,
      )}
    >
      <span className="truncate">{t("name")}</span>
    </Link>
  );
}
