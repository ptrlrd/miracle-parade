"use client";

import { useEffect } from "react";
import { jp } from "@/app/[locale]/jp-font";

export default function JapaneseFont() {
  useEffect(() => {
    const root = document.documentElement;
    root.classList.add(jp.variable);
    return () => root.classList.remove(jp.variable);
  }, []);
  return null;
}
