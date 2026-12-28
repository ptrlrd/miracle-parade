"use client";

import { useRef, type ComponentPropsWithoutRef } from "react";
import { cn } from "@/lib/cn";
import { isServer, type GameServer } from "@/lib/daily-reset";
import {
  STAR_CODE_EXAMPLE,
  STAR_CODE_PREFIXES,
  STAR_CODE_TAIL_MAX,
  editStarCode,
  splitStarCode,
} from "@/lib/friend-card";
import { inputClasses } from "./Field";

type Props = Omit<ComponentPropsWithoutRef<"input">, "value" | "onChange" | "maxLength"> & {
  value: string;
  server: string;
  onCode: (code: string, server: GameServer | null) => void;
};

export function StarCodeInput({ value, server, onCode, className, ...rest }: Props) {
  const known = isServer(server);
  const split = splitStarCode(value);
  const legacy = value !== "" && split === null;
  const prefixed = known && !legacy;
  const shown = prefixed ? (split?.tail ?? "") : value;
  const label = split?.prefix ?? (known ? STAR_CODE_PREFIXES[server] : "");
  const last = useRef({ code: "", dashed: false });
  return (
    <span
      className={cn(
        inputClasses(),
        "flex items-center gap-1 has-disabled:cursor-not-allowed has-disabled:border-line has-disabled:bg-ground-deep has-disabled:opacity-55 has-[:focus-visible]:outline-3 has-[:focus-visible]:outline-focus",
        className,
      )}
    >
      {prefixed && (
        <span aria-hidden className="flex-none font-bold text-muted">
          {label}-
        </span>
      )}
      <input
        type="text"
        value={shown}
        onChange={(event) => {
          const next = editStarCode(last.current, value, event.target.value, server);
          last.current = { code: next.code, dashed: next.dashed };
          onCode(next.code, next.server);
        }}
        maxLength={prefixed ? STAR_CODE_TAIL_MAX + 8 : STAR_CODE_TAIL_MAX + 6}
        placeholder={prefixed ? STAR_CODE_EXAMPLE.split("-")[1] : STAR_CODE_EXAMPLE}
        autoComplete="off"
        autoCapitalize="characters"
        spellCheck={false}
        className="min-w-0 flex-1 bg-transparent uppercase text-inherit outline-none placeholder:text-muted disabled:cursor-not-allowed"
        {...rest}
      />
    </span>
  );
}
