"use client";

import { useAccount } from "@/app/components/account/account-store";
import { Link } from "@/i18n/navigation";

const param = (entryId: string) => `?entry=${encodeURIComponent(entryId)}`;

export function EditTab({ entryId, label, className }: { entryId: string; label: string; className: string }) {
  return (
    <Link href={`/contribute/edit${param(entryId)}`} prefetch={false} className={className}>
      {label}
    </Link>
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
