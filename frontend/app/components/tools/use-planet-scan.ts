"use client";

import { useEffect, useEffectEvent, useRef, useState, useSyncExternalStore } from "react";
import { ApiError, editorApi, type OwnMarketListing } from "@/lib/editor-api";
import {
  SCAN_POLL_MS,
  failedScan,
  isScanning,
  minutesUntil,
  type PlanetScanRun,
  type PlanetScanState,
} from "@/lib/planet-scan";

const SECOND_MS = 1_000;
const MINUTE_MS = 60_000;

function subscribeSecond(onChange: () => void): () => void {
  const timer = window.setInterval(onChange, SECOND_MS);
  return () => window.clearInterval(timer);
}

export function useMinutesUntil(moment: string | null): number {
  return useSyncExternalStore(
    subscribeSecond,
    () => minutesUntil(moment, Date.now()),
    () => 0,
  );
}

export function localTime(): { timeZone: string } {
  return { timeZone: Intl.DateTimeFormat().resolvedOptions().timeZone };
}

export interface OwnMarket {
  listing: OwnMarketListing | null;
  planetScan: PlanetScanState | null;
}

export interface PlanetScanControls {
  state: PlanetScanState | null;
  starting: boolean;
  offline: boolean;
  stopped: boolean;
  start: (starCode: string, name: string, keep: boolean) => Promise<void>;
  stop: () => Promise<void>;
  putAway: () => void;
  setKeep: (keep: boolean) => Promise<boolean>;
}

function withScan(own: OwnMarket, scan: PlanetScanRun | null): OwnMarket {
  return own.planetScan ? { ...own, planetScan: { ...own.planetScan, scan } } : own;
}

function scanOfError(error: unknown, starCode: string): PlanetScanRun {
  const status = error instanceof ApiError ? error.status : null;
  const waited = error instanceof ApiError && error.retryAfter ? error.retryAfter * SECOND_MS : MINUTE_MS;
  const reason = status === 422 ? "shape" : status === 429 ? "limit" : "down";
  return failedScan(starCode, reason, Date.now() + waited);
}

export function usePlanetScan({
  state,
  token,
  change,
  onToken,
  onDone,
}: {
  state: PlanetScanState | null;
  token: string;
  change: (update: (own: OwnMarket) => OwnMarket) => void;
  onToken: (token: string) => void;
  onDone: (listing: OwnMarketListing) => void;
}): PlanetScanControls {
  const [starting, setStarting] = useState(false);
  const [offline, setOffline] = useState(false);
  const [stopped, setStopped] = useState(false);
  const busy = useRef(false);
  const scanning = isScanning(state?.scan);

  function take({ listing, ...planetScan }: PlanetScanState & { listing: OwnMarketListing | null }): void {
    setOffline(false);
    change(() => ({ listing, planetScan }));
    if (planetScan.scan?.state === "done" && listing) onDone(listing);
  }

  const poll = useEffectEvent(async (alive: () => boolean) => {
    if (document.hidden) return;
    try {
      const found = await editorApi.planetScan(token);
      if (alive()) take(found);
    } catch (error) {
      if (alive()) setOffline(!(error instanceof ApiError));
    }
  });

  useEffect(() => {
    if (!scanning) return;
    let live = true;
    let timer = 0;
    const next = () => {
      timer = window.setTimeout(() => {
        void poll(() => live).finally(() => {
          if (live) next();
        });
      }, SCAN_POLL_MS);
    };
    next();
    return () => {
      live = false;
      window.clearTimeout(timer);
    };
  }, [scanning, token]);

  async function start(starCode: string, name: string, keep: boolean): Promise<void> {
    if (busy.current || scanning) return;
    busy.current = true;
    setStarting(true);
    setStopped(false);
    setOffline(false);
    try {
      const { scan, token: issued } = await editorApi.startPlanetScan({ starCode, name, keep }, token);
      if (issued) onToken(issued);
      if (scan.state === "done") take(await editorApi.planetScan(issued ?? token));
      else change((own) => withScan(own, scan));
    } catch (error) {
      change((own) => withScan(own, scanOfError(error, starCode)));
    } finally {
      busy.current = false;
      setStarting(false);
    }
  }

  async function stop(): Promise<void> {
    change((own) => withScan(own, null));
    setStopped(true);
    await editorApi.stopPlanetScan(token).catch(() => undefined);
  }

  function putAway(): void {
    setStopped(false);
    const scan = state?.scan;
    if (!scan || isScanning(scan)) return;
    change((own) => withScan(own, null));
    if (scan.state === "failed") void editorApi.stopPlanetScan(token).catch(() => undefined);
  }

  async function setKeep(keep: boolean): Promise<boolean> {
    try {
      const next = await editorApi.keepPlanetListed(keep, token);
      change((own) => ({ ...own, planetScan: { ...next, scan: own.planetScan?.scan ?? null } }));
      return true;
    } catch {
      return false;
    }
  }

  return { state, starting, offline, stopped, start, stop, putAway, setKeep };
}
