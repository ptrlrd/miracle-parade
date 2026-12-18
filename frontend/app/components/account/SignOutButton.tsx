"use client";

import { useState } from "react";
import { useTranslations } from "next-intl";
import { LogOut } from "lucide-react";
import { Button } from "@/app/components/ui";
import { cn } from "@/lib/cn";
import { signOut } from "./account-store";

export function SignOutButton({
  className,
  size,
}: {
  className?: string;
  size?: "sm" | "compact" | "md";
}) {
  const t = useTranslations("editor");
  const [leaving, setLeaving] = useState(false);
  return (
    <Button
      variant="secondary"
      size={size}
      disabled={leaving}
      aria-busy={leaving}
      className={cn("min-h-11", className)}
      onClick={() => {
        setLeaving(true);
        void signOut().finally(() => {
          setLeaving(false);
        });
      }}
    >
      <LogOut aria-hidden className="size-4" strokeWidth={2.4} />
      {t("signOut")}
    </Button>
  );
}
