"use client";

import { useEffect } from "react";
import { hashOf } from "@/lib/hash";

function open() {
  const id = hashOf(window.location.hash);
  if (!id) return;
  const target = document.getElementById(id);
  if (target instanceof HTMLDetailsElement) {
    target.open = true;
    target.scrollIntoView();
  }
}

export function OpenOnHash() {
  useEffect(() => {
    open();
    window.addEventListener("hashchange", open);
    return () => window.removeEventListener("hashchange", open);
  }, []);
  return null;
}
