"use client";

import { useSessionView } from "@/app/components/account/session-view";
import { buttonClasses, type ButtonStyle } from "@/app/components/ui/Button";
import { Link } from "@/i18n/navigation";
import { cn } from "@/lib/cn";

export function PassportLink({
  label,
  variant = "secondary",
  size = "compact",
  className,
}: ButtonStyle & { label: string; className?: string }) {
  const view = useSessionView();
  const classes = cn(buttonClasses({ variant, size }), className);
  if (view === "pending") {
    return (
      <span aria-hidden className={cn(classes, "invisible")}>
        {label}
      </span>
    );
  }
  return (
    <Link href={view === "signedIn" ? "/account#passport" : "/tools/passport"} className={classes}>
      {label}
    </Link>
  );
}
