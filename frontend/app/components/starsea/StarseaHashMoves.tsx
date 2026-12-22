"use client";

import { useEffect } from "react";
import { useRouter } from "@/i18n/navigation";

const MOVED: Record<string, string> = {
  "starmap-neighbors": "/starsea/hexia#galaxy-starmap-neighbors",
  "planet-exclusive-creatures": "/starsea/hexia#galaxy-planet-exclusive-creatures",
  "islet-specialty-creatures": "/starsea/hexia#galaxy-islet-specialty-creatures",
  companions: "/neighbors#planner",
};

export function StarseaHashMoves() {
  const router = useRouter();
  useEffect(() => {
    const target = MOVED[window.location.hash.slice(1)];
    if (target) router.replace(target);
  }, [router]);
  return null;
}
