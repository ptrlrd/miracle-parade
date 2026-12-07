"use client";

import { useEffect, useRef, useState } from "react";
import { useTranslations } from "next-intl";
import { cn } from "@/lib/cn";
import { StageNote } from "./ModelCanvas";
import type { RoomHandlers, RoomScene, RoomSpec } from "./room-scene";

export function RoomStage({
  room,
  label,
  className,
  onSelect,
  onMove,
}: {
  room: RoomSpec;
  label: string;
  className?: string;
} & RoomHandlers) {
  const t = useTranslations("model");
  const host = useRef<HTMLDivElement>(null);
  const scene = useRef<RoomScene | null>(null);
  const latest = useRef({ room, onSelect, onMove });
  const [status, setStatus] = useState<"loading" | "ready" | "failed">("loading");
  const [missing, setMissing] = useState(0);

  useEffect(() => {
    latest.current = { room, onSelect, onMove };
  });

  useEffect(() => {
    const element = host.current;
    if (!element) return;
    let stopped = false;
    import("./room-scene")
      .then(({ RoomScene: Scene }) => {
        if (stopped) return null;
        const made = new Scene(element, {
          onSelect: (index) => latest.current.onSelect(index),
          onMove: (index, x, y) => latest.current.onMove(index, x, y),
        });
        scene.current = made;
        return made.show(latest.current.room);
      })
      .then((lost) => {
        if (stopped) return;
        if (typeof lost === "number") setMissing(lost);
        setStatus("ready");
      })
      .catch(() => {
        if (!stopped) setStatus("failed");
      });
    return () => {
      stopped = true;
      scene.current?.dispose();
      scene.current = null;
    };
  }, []);

  useEffect(() => {
    let current = true;
    scene.current
      ?.show(room)
      .then((lost) => {
        if (current && typeof lost === "number") setMissing(lost);
      })
      .catch(() => {});
    return () => {
      current = false;
    };
  }, [room]);

  return (
    <div className="flex flex-col gap-1.5">
      <div
        ref={host}
        role="img"
        aria-label={label}
        className={cn("relative w-full overflow-hidden", className)}
      >
        {status === "loading" && <StageNote>{t("loading")}</StageNote>}
        {status === "failed" && <StageNote>{t("unavailable")}</StageNote>}
      </div>
      {missing > 0 && (
        <p className="text-center text-fine text-muted">{t("piecesMissing", { count: missing })}</p>
      )}
    </div>
  );
}
