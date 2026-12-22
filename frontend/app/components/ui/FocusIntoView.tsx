"use client";

import { useEffect, useRef } from "react";

export function FocusIntoView() {
  const marker = useRef<HTMLSpanElement>(null);
  useEffect(() => {
    const row = marker.current?.parentElement;
    if (!row) return;
    const reveal = (event: FocusEvent) => {
      if (event.target instanceof HTMLElement && event.target !== row) {
        event.target.scrollIntoView({ inline: "nearest", block: "nearest" });
      }
    };
    row.addEventListener("focusin", reveal);
    return () => row.removeEventListener("focusin", reveal);
  }, []);
  return <span ref={marker} hidden />;
}
