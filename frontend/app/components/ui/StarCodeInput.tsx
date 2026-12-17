"use client";

import type { ComponentPropsWithoutRef } from "react";
import { cn } from "@/lib/cn";
import { isServer, type GameServer } from "@/lib/daily-reset";
import {
  STAR_CODE_EXAMPLE,
  STAR_CODE_PREFIXES,
  STAR_CODE_TAIL_MAX,
  starCodeTail,
  typeStarCode,
} from "@/lib/friend-card";
import { inputClasses } from "./Field";

type Props = Omit<ComponentPropsWithoutRef<"input">, "value" | "onChange" | "maxLength"> & {
  value: string;
  server: string;
  onCode: (code: string, server: GameServer | null) => void;
};

export function StarCodeInput({ value, server, onCode, className, ...rest }: Props) {
  const known = isServer(server);
  const tail = starCodeTail(value);
  const legacy = value !== "" && tail === "";
  const prefixed = known && !legacy;
  const shown = prefixed ? tail : value;
  return (
    <span
      className={cn(
        inputClasses(),
        "flex items-center gap-1 has-[:focus-visible]:outline-3 has-[:focus-visible]:outline-focus",
        className,
      )}
    >
      {prefixed && (
        <span aria-hidden className="flex-none font-bold text-muted">
          {STAR_CODE_PREFIXES[server]}-
        </span>
      )}
      <input
        type="text"
        value={shown}
        onChange={(event) => {
          const next = typeStarCode(event.target.value, server, legacy);
          onCode(next.code, next.server);
        }}
        maxLength={prefixed ? STAR_CODE_TAIL_MAX + 8 : STAR_CODE_TAIL_MAX + 6}
        placeholder={prefixed ? STAR_CODE_EXAMPLE.split("-")[1] : STAR_CODE_EXAMPLE}
        autoComplete="off"
        autoCapitalize="characters"
        spellCheck={false}
        className="min-w-0 flex-1 bg-transparent uppercase text-inherit outline-none placeholder:text-muted"
        {...rest}
      />
    </span>
  );
}
