"use client";

import { useAccount } from "@/app/components/account/account-store";
import { buttonClasses, type ButtonStyle } from "@/app/components/ui/Button";
import { Link } from "@/i18n/navigation";
import { cn } from "@/lib/cn";

export function PassportLink({
  label,
  variant = "secondary",
  size = "compact",
  className,
}: ButtonStyle & { label: string; className?: string }) {
  const account = useAccount({ eager: true });
  const href = account.status === "signedIn" ? "/account#passport" : "/tools/passport";
  return (
    <Link href={href} className={cn(buttonClasses({ variant, size }), className)}>
      {label}
    </Link>
  );
}
