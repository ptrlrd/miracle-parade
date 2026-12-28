"use client";

import { useEffect } from "react";
import { hashOf } from "@/lib/hash";

const DETAIL = ".vignette-detail";

function openDetail(): HTMLElement | null {
  const id = hashOf(window.location.hash);
  const target = id ? document.getElementById(id) : null;
  return target?.matches(DETAIL) ? target : null;
}

export function DetailKeys() {
  useEffect(() => {
    let lastCard: string | null = null;
    const sync = () => {
      const open = openDetail();
      if (open) {
        lastCard = open.dataset.card ?? null;
        open.querySelector<HTMLElement>("[data-close]")?.focus({ preventScroll: true });
      } else if (lastCard) {
        document.getElementById(lastCard)?.querySelector<HTMLElement>("a")?.focus({ preventScroll: true });
        lastCard = null;
      }
    };
    const onKey = (event: KeyboardEvent) => {
      if (event.key !== "Escape") return;
      openDetail()?.querySelector<HTMLElement>("[data-close]")?.click();
    };
    sync();
    window.addEventListener("hashchange", sync);
    document.addEventListener("keydown", onKey);
    return () => {
      window.removeEventListener("hashchange", sync);
      document.removeEventListener("keydown", onKey);
    };
  }, []);
  return null;
}
