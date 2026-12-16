"use client";

import { useAccount } from "@/app/components/account/account-store";
import { Link, useRouter } from "@/i18n/navigation";
import { cn } from "@/lib/cn";

const param = (entryId: string) => `?entry=${encodeURIComponent(entryId)}`;

export function EditTab({ entryId, label, className }: { entryId: string; label: string; className: string }) {
  const router = useRouter();
  return (
    <button
      type="button"
      onClick={() => router.push(`/contribute/edit${param(entryId)}`)}
      className={cn(className, "cursor-pointer")}
    >
      {label}
    </button>
  );
}

export function HistoryTab({ entryId, label, className }: { entryId: string; label: string; className: string }) {
  const account = useAccount();
  if (account.status !== "signedIn" || !account.me.permissions.edit) return null;
  return (
    <Link href={`/contribute/history${param(entryId)}`} prefetch={false} className={className}>
      {label}
    </Link>
  );
}
