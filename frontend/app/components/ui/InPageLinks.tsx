"use client";

import { useEffect } from "react";
import { shownElementById } from "@/lib/hash";
import { hashTargetId, IN_PAGE_HANDLER_KEY, isPlainClick, jumpBehavior } from "@/lib/in-page-links";

function headingOf(target: HTMLElement): HTMLElement {
  if (target.matches("h1,h2,h3,h4,h5,h6")) return target;
  return target.querySelector<HTMLElement>("h1,h2,h3,h4,h5,h6") ?? target;
}

export function focusOn(target: HTMLElement) {
  const focusable = headingOf(target);
  if (!focusable.hasAttribute("tabindex")) focusable.setAttribute("tabindex", "-1");
  focusable.focus({ preventScroll: true });
}

export function InPageLinks() {
  useEffect(() => {
    const onClick = (event: MouseEvent) => {
      if (!isPlainClick(event)) return;
      const link = (event.target as Element | null)?.closest?.("a");
      if (!link || (link.target && link.target !== "_self") || link.hasAttribute("download")) return;
      const id = hashTargetId(link.getAttribute("href"));
      if (id === null) return;
      const target: HTMLElement | null = id === "" ? document.documentElement : shownElementById(id);
      if (!target) return;
      event.preventDefault();
      const still = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
      const top = id === "" ? 0 : target.getBoundingClientRect().top;
      const behavior = jumpBehavior(top, window.innerHeight, still);
      if (id === "") window.scrollTo({ top: 0, behavior });
      else target.scrollIntoView({ behavior, block: "start" });
      const url = new URL(window.location.href);
      url.hash = id === "" ? "" : `#${link.getAttribute("href")!.slice(1)}`;
      const next = `${url.pathname}${url.search}${url.hash}`;
      if (next !== `${window.location.pathname}${window.location.search}${window.location.hash}`) {
        window.history.replaceState(window.history.state, "", next);
        window.dispatchEvent(new HashChangeEvent("hashchange"));
      }
      window.dispatchEvent(new CustomEvent("in-page-jump", { detail: id }));
      if (id !== "" && target.id !== "main-content") focusOn(target);
    };
    const early = (window as unknown as Record<string, EventListener | undefined>)[IN_PAGE_HANDLER_KEY];
    if (early) document.removeEventListener("click", early);
    document.addEventListener("click", onClick);
    return () => document.removeEventListener("click", onClick);
  }, []);
  return null;
}
