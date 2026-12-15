"use client";

import { useState } from "react";
import type { Me } from "@/lib/editor-api";
import { cn } from "@/lib/cn";

function avatarUrl(user: Me["user"]): string | null {
  if (!user.avatar || !user.discordId || !/^\d+$/.test(user.discordId)) return null;
  return `https://cdn.discordapp.com/avatars/${user.discordId}/${user.avatar}.png?size=128`;
}

export function AccountAvatar({ user, className }: { user: Me["user"]; className?: string }) {
  const url = avatarUrl(user);
  const [broken, setBroken] = useState<string | null>(null);
  const shown = url && broken !== url ? url : null;
  return (
    <span
      aria-hidden
      className={cn(
        "flex shrink-0 items-center justify-center overflow-hidden rounded-full border-[3px] border-paper bg-tile-green font-display font-extrabold text-ink uppercase",
        className,
      )}
    >
      {shown ? (
        // eslint-disable-next-line @next/next/no-img-element
        <img
          src={shown}
          alt=""
          width={128}
          height={128}
          decoding="async"
          referrerPolicy="no-referrer"
          onError={() => setBroken(shown)}
          className="size-full object-cover"
        />
      ) : (
        [...user.username][0]
      )}
    </span>
  );
}
