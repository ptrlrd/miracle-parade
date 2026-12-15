"use client";

import { useEffect, useEffectEvent, useState } from "react";
import { ApiError, editorApi } from "@/lib/editor-api";
import {
  LOOKUP_POLL_MS,
  lookupWhy,
  readStarCode,
  refusalWhy,
  type LookupJob,
  type LookupWhy,
  type StarCode,
} from "@/lib/star-code";

export type PlanetLookupState =
  | { phase: "idle" }
  | { phase: "asking"; star: StarCode }
  | { phase: "waiting"; star: StarCode; job: LookupJob; tries: number }
  | { phase: "ok"; star: StarCode; job: LookupJob }
  | { phase: "failed"; star: StarCode | null; why: LookupWhy };

export function usePlanetLookup({
  token,
  onToken,
  onListed,
}: {
  token: string;
  onToken: (token: string, star: StarCode) => void;
  onListed: (job: LookupJob) => void;
}) {
  const [state, setState] = useState<PlanetLookupState>({ phase: "idle" });

  function settle(star: StarCode, job: LookupJob, tries = 0) {
    if (job.status === "ok") {
      setState({ phase: "ok", star, job });
      onListed(job);
    } else if (job.status === "failed") {
      setState({ phase: "failed", star, why: lookupWhy(job.why) });
    } else {
      setState({ phase: "waiting", star, job, tries });
    }
  }

  const settleLater = useEffectEvent(settle);

  async function start(typed: string) {
    const star = readStarCode(typed);
    if (!star) {
      setState({ phase: "failed", star: null, why: "shape" });
      return;
    }
    setState({ phase: "asking", star });
    try {
      const job = await editorApi.lookupPlanet(star.code, token);
      if (job.token) onToken(job.token, star);
      settle(star, job);
    } catch (error) {
      const why = error instanceof ApiError ? refusalWhy(error.status) : "failed";
      setState({ phase: "failed", star, why });
    }
  }

  const waitingFor = state.phase === "waiting" ? state : null;
  useEffect(() => {
    if (!waitingFor) return;
    const { star, job, tries } = waitingFor;
    let current = true;
    const timer = window.setTimeout(() => {
      editorApi
        .followPlanetLookup(job.id)
        .then((next) => {
          if (current) settleLater(star, next);
        })
        .catch((error: unknown) => {
          if (!current) return;
          if (error instanceof ApiError && error.status === 404) {
            setState({ phase: "failed", star, why: "failed" });
          } else {
            settleLater(star, job, tries + 1);
          }
        });
    }, LOOKUP_POLL_MS);
    return () => {
      current = false;
      window.clearTimeout(timer);
    };
  }, [waitingFor]);

  return { state, start, reset: () => setState({ phase: "idle" }) };
}
