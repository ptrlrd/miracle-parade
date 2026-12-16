"use client";

import { useEffect, useRef } from "react";

const READING_LINE = 160;

export function ContentsSpy({ ids }: { ids: string[] }) {
  const anchor = useRef<HTMLSpanElement>(null);
  const key = ids.join(" ");

  useEffect(() => {
    const nav = anchor.current?.closest("nav");
    if (!nav) return;
    const sections = key
      .split(" ")
      .map((id) => document.getElementById(id))
      .filter((section): section is HTMLElement => section !== null);
    const links = new Map(
      sections.map((section) => [section.id, nav.querySelector<HTMLAnchorElement>(`a[href="#${section.id}"]`)]),
    );
    let frame = 0;
    let shown = "";
    const mark = () => {
      frame = 0;
      const passed = sections.filter((section) => section.getBoundingClientRect().top <= READING_LINE);
      const current = passed.at(-1)?.id ?? "";
      if (current === shown) return;
      if (shown) links.get(shown)?.removeAttribute("aria-current");
      if (current) links.get(current)?.setAttribute("aria-current", "location");
      shown = current;
    };
    const onScroll = () => {
      if (!frame) frame = requestAnimationFrame(mark);
    };
    mark();
    window.addEventListener("scroll", onScroll, { passive: true });
    window.addEventListener("resize", onScroll, { passive: true });
    return () => {
      if (frame) cancelAnimationFrame(frame);
      window.removeEventListener("scroll", onScroll);
      window.removeEventListener("resize", onScroll);
    };
  }, [key]);

  return <span ref={anchor} hidden />;
}
