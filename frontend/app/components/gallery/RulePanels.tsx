"use client";

import { useCallback, useSyncExternalStore, type ReactNode } from "react";
import { Segmented } from "@/app/components/ui";

export interface RulePanel {
  key: string;
  label: string;
  title: string;
  content: ReactNode;
}

const never = () => () => {};
const useScripted = () => useSyncExternalStore(never, () => true, () => false);

function subscribe(onChange: () => void): () => void {
  window.addEventListener("popstate", onChange);
  return () => window.removeEventListener("popstate", onChange);
}

function readParam(param: string): string | null {
  return new URLSearchParams(window.location.search).get(param);
}

export function RulePanels({
  param,
  legend,
  panels,
}: {
  param: string;
  legend: string;
  panels: RulePanel[];
}) {
  const script = useScripted();
  const asked = useSyncExternalStore(
    subscribe,
    () => readParam(param),
    () => null,
  );
  const picked = panels.some((panel) => panel.key === asked) ? (asked as string) : panels[0].key;
  const choose = useCallback(
    (key: string) => {
      const url = new URL(window.location.href);
      if (key === panels[0].key) url.searchParams.delete(param);
      else url.searchParams.set(param, key);
      window.history.replaceState(null, "", `${url.pathname}${url.search}${url.hash}`);
      window.dispatchEvent(new PopStateEvent("popstate"));
    },
    [param, panels],
  );
  return (
    <div className="flex flex-col gap-3">
      {script && (
        <Segmented
          legend={legend}
          options={panels.map((panel) => ({ value: panel.key, label: panel.label }))}
          value={picked}
          onChange={choose}
        />
      )}
      {panels.map((panel) => (
        <div key={panel.key} hidden={script && panel.key !== picked}>
          <h3 className={script ? "sr-only" : "mb-2 font-display text-subhead font-extrabold"}>{panel.title}</h3>
          {panel.content}
        </div>
      ))}
    </div>
  );
}
