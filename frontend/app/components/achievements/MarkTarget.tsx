"use client";

import { useEffect } from "react";
import { hashOf } from "@/lib/hash";

export function MarkTarget() {
  useEffect(() => {
    let marked: HTMLElement | null = null;
    const clear = () => marked?.removeAttribute("data-marked");
    const mark = () => {
      clear();
      const id = hashOf(window.location.hash);
      marked = id ? document.getElementById(id) : null;
      marked?.setAttribute("data-marked", "");
    };
    mark();
    window.addEventListener("hashchange", mark);
    return () => {
      window.removeEventListener("hashchange", mark);
      clear();
    };
  }, []);
  return null;
}
