"use client";

import { useEffect, useRef } from "react";
import { hashOf } from "@/lib/hash";
import { cameWithTheDocument } from "@/lib/hash-arrival";
import { sectionInView } from "@/lib/section-in-view";

const BAND_TOP = 100;
const LINE = 140;

let settledAt = "";

export function JumpSpy({ ids }: { ids: string[] }) {
  const marker = useRef<HTMLSpanElement>(null);
  const key = ids.join(" ");

  useEffect(() => {
    const nav = marker.current?.closest("nav");
    if (!nav) return;
    const names = key.split(" ").filter(Boolean);
    const links = new Map<string, HTMLAnchorElement>();
    for (const id of names) {
      const link = nav.querySelector<HTMLAnchorElement>(`a[href="#${CSS.escape(id)}"]`);
      if (link) links.set(id, link);
    }
    const targets = names.flatMap((id) => {
      const element = document.getElementById(id);
      return element ? [element] : [];
    });
    if (targets.length === 0) return;
    const row = nav.querySelector<HTMLElement>(".scroll-fade") ?? nav;
    const root = document.documentElement;
    const inBand = new Set<string>();
    let current: string | null = null;

    const bar = nav.hasAttribute("data-jump-bar");
    const measure = () => root.style.setProperty("--jump-height", `${nav.offsetHeight}px`);
    const sizer = new ResizeObserver(measure);
    if (bar) {
      measure();
      sizer.observe(nav);
    }

    let pinned = false;

    const centered = (link: HTMLAnchorElement) =>
      link.offsetLeft >= row.scrollLeft && link.offsetLeft + link.offsetWidth <= row.scrollLeft + row.clientWidth;

    const show = (id: string, force = false) => {
      if (id === current && !force) return;
      const changed = id !== current;
      current = id;
      for (const [name, link] of links) {
        if (name === id) link.setAttribute("aria-current", "location");
        else link.removeAttribute("aria-current");
      }
      const link = links.get(id);
      if (!link || row.scrollWidth <= row.clientWidth + 1) return;
      if (!changed && centered(link)) return;
      if (!force && centered(link)) return;
      const still = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
      row.scrollTo({
        left: link.offsetLeft - (row.clientWidth - link.offsetWidth) / 2,
        behavior: still ? "auto" : "smooth",
      });
    };

    const settle = () => {
      if (settledAt === window.location.href || !cameWithTheDocument()) return;
      settledAt = window.location.href;
      const id = hashOf(window.location.hash);
      const target = targets.find((element) => element.id === id);
      if (target && !(target instanceof HTMLDetailsElement)) target.scrollIntoView();
    };
    if (document.readyState === "complete") settle();
    else window.addEventListener("load", settle, { once: true });

    const pin = () => {
      const header = document.querySelector("header")?.getBoundingClientRect().bottom ?? 0;
      const stuck = nav.getBoundingClientRect().top <= header + 1 && window.scrollY > 0;
      if (stuck) nav.setAttribute("data-pinned", "");
      else nav.removeAttribute("data-pinned");
    };
    pin();

    const onJump = (event: Event) => {
      const id = (event as CustomEvent<string>).detail;
      pinned = links.has(id);
      if (pinned) show(id, true);
      settledAt = window.location.href;
    };
    window.addEventListener("in-page-jump", onJump);

    const atEnd = () => window.innerHeight + window.scrollY >= document.documentElement.scrollHeight - 2;

    const release = () => {
      if (!pinned) return;
      pinned = false;
      decide();
    };
    const releaseOnKey = (event: KeyboardEvent) => {
      if (["ArrowUp", "ArrowDown", "PageUp", "PageDown", "Home", "End", " "].includes(event.key)) release();
    };
    window.addEventListener("wheel", release, { passive: true });
    window.addEventListener("touchmove", release, { passive: true });
    window.addEventListener("keydown", releaseOnKey);

    function decide() {
      if (pinned || (inBand.size === 0 && atEnd())) return;
      const marks = targets.map((element) => ({
        id: element.id,
        top: element.getBoundingClientRect().top,
        inBand: inBand.has(element.id),
        shown: element.getClientRects().length > 0,
      }));
      const id = sectionInView(marks, LINE);
      if (id) show(id);
    };

    const observer = new IntersectionObserver(
      (entries) => {
        for (const entry of entries) {
          if (entry.isIntersecting) inBand.add(entry.target.id);
          else inBand.delete(entry.target.id);
        }
        decide();
      },
      { rootMargin: `-${BAND_TOP}px 0px -55% 0px` },
    );
    for (const element of targets) observer.observe(element);

    const onScroll = () => {
      pin();
      if (pinned) return;
      const last = targets.at(-1)!;
      if (atEnd() && last.getBoundingClientRect().top < window.innerHeight) show(last.id);
      else if (inBand.size === 0) decide();
    };
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => {
      observer.disconnect();
      sizer.disconnect();
      window.removeEventListener("load", settle);
      window.removeEventListener("scroll", onScroll);
      window.removeEventListener("in-page-jump", onJump);
      window.removeEventListener("wheel", release);
      window.removeEventListener("touchmove", release);
      window.removeEventListener("keydown", releaseOnKey);
      if (bar) root.style.removeProperty("--jump-height");
    };
  }, [key]);

  return <span ref={marker} hidden />;
}
