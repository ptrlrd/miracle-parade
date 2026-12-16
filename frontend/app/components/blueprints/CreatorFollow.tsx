"use client";

import { useState } from "react";
import { useTranslations } from "next-intl";
import { useFormatter } from "next-intl";
import { cn } from "@/lib/cn";
import { FollowButton } from "./SocialParts";

export function CreatorFollow({ handle, followers, className }: { handle: string; followers: number; className?: string }) {
  const t = useTranslations("blueprintSocial");
  const format = useFormatter();
  const [count, setCount] = useState(followers);
  return (
    <div className={cn("flex flex-wrap items-center gap-3", className)}>
      <span role="status" className="text-small font-bold tabular-nums">
        {t("followers", { count, shown: format.number(count) })}
      </span>
      <FollowButton handle={handle} onFollowers={setCount} />
    </div>
  );
}
