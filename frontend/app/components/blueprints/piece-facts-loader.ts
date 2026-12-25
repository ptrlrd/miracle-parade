import { useCallback, useEffect, useState } from "react";
import { useLocale } from "next-intl";
import { validPieceFacts, type PieceFacts } from "@/lib/piece-facts";

const loaded = new Map<string, Promise<PieceFacts>>();

export function loadPieceFacts(locale: string): Promise<PieceFacts> {
  const known = loaded.get(locale);
  if (known) return known;
  const pending = fetch(`/piece-facts/${locale}.json`).then(async (response) => {
    if (!response.ok) throw new Error(`Piece facts answered ${response.status}`);
    const facts = validPieceFacts(await response.json());
    if (!facts) throw new Error("Piece facts have no usable data");
    return facts;
  });
  pending.catch(() => loaded.delete(locale));
  loaded.set(locale, pending);
  return pending;
}

export interface FactsAnswer {
  facts: PieceFacts | null;
  failed: boolean;
}

export function usePieceFacts(): FactsAnswer & { retry: () => void } {
  const locale = useLocale();
  const [round, setRound] = useState(0);
  const [answer, setAnswer] = useState<{ locale: string; round: number; facts: PieceFacts | null } | null>(null);

  useEffect(() => {
    let current = true;
    loadPieceFacts(locale)
      .then((facts) => {
        if (current) setAnswer({ locale, round, facts });
      })
      .catch(() => {
        if (current) setAnswer({ locale, round, facts: null });
      });
    return () => {
      current = false;
    };
  }, [locale, round]);

  const retry = useCallback(() => setRound((now) => now + 1), []);
  const current = answer?.locale === locale && answer.round === round ? answer : null;
  return { facts: current?.facts ?? null, failed: current !== null && current.facts === null, retry };
}
