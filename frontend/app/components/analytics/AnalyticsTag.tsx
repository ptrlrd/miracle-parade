"use client";

import { useEffect } from "react";
import { TAG_MANAGER_SCRIPT } from "@/lib/site";
import { useAnalyticsState } from "./analytics-store";

const TAG_ELEMENT_ID = "mp-analytics-tag";

export function AnalyticsTag() {
  const load = useAnalyticsState()?.load ?? false;

  useEffect(() => {
    if (!load || document.getElementById(TAG_ELEMENT_ID)) return;
    const script = document.createElement("script");
    script.id = TAG_ELEMENT_ID;
    script.text = TAG_MANAGER_SCRIPT;
    document.head.appendChild(script);
  }, [load]);

  return null;
}

export function analyticsTagLoaded(): boolean {
  return document.getElementById(TAG_ELEMENT_ID) !== null;
}
