"use client";

import { useEffect } from "react";
import { isProductionHost } from "@/lib/analytics-host";
import { ANALYTICS_ID } from "@/lib/site";
import { useAnalyticsState } from "./analytics-store";

const TAG_ELEMENT_ID = "mp-analytics-tag";
const IDLE_TIMEOUT_MS = 4000;
const FALLBACK_DELAY_MS = 1500;

const INIT_SCRIPT = `window.dataLayer=window.dataLayer||[];function gtag(){dataLayer.push(arguments)}gtag("js",new Date());gtag("config","${ANALYTICS_ID}")`;

let keptOut = false;

export function keepAnalyticsOut() {
  keptOut = true;
}

export function mayLoadAnalytics(hostname: string): boolean {
  return !keptOut && isProductionHost(hostname);
}

function inject() {
  if (!mayLoadAnalytics(window.location.hostname) || document.getElementById(TAG_ELEMENT_ID)) return;
  const init = document.createElement("script");
  init.id = TAG_ELEMENT_ID;
  init.text = INIT_SCRIPT;
  document.head.appendChild(init);
  const library = document.createElement("script");
  library.async = true;
  library.src = `https://www.googletagmanager.com/gtag/js?id=${ANALYTICS_ID}`;
  document.head.appendChild(library);
}

export function AnalyticsTag() {
  const load = useAnalyticsState()?.load ?? false;

  useEffect(() => {
    if (!load || !mayLoadAnalytics(window.location.hostname) || document.getElementById(TAG_ELEMENT_ID)) return;
    const idle = window.requestIdleCallback as typeof window.requestIdleCallback | undefined;
    if (idle) {
      const handle = idle(inject, { timeout: IDLE_TIMEOUT_MS });
      return () => window.cancelIdleCallback(handle);
    }
    const timer = window.setTimeout(inject, FALLBACK_DELAY_MS);
    return () => window.clearTimeout(timer);
  }, [load]);

  return null;
}

export function analyticsTagLoaded(): boolean {
  return document.getElementById(TAG_ELEMENT_ID) !== null;
}
