import { announcePlanetSaved } from "./planet-saved";
import {
  CHARACTER_EVENT,
  readCharacter,
  setCharacter,
} from "@/app/components/character/character-store";
import { DAILY_EVENT, writeDaily } from "@/app/components/daily/daily-store";
import {
  FOUND_EVENT,
  clearFoundPending,
  foundChanges,
  readFoundPending,
  replaceFound,
  restoreFoundPending,
  withPending,
} from "@/app/components/found/found-store";
import {
  STARS_EVENT,
  clearStarsPending,
  readStarsPending,
  replaceStars,
  restoreStarsPending,
  starChanges,
  withStarsPending,
} from "@/app/components/found/stars-store";
import {
  PLANET_EVENT,
  setMyPlanet,
  setPlanetName,
} from "@/app/components/planet/my-planet";
import { setSyncedUser } from "@/lib/synced-user";
import { forgetSynced, wearingSettled } from "@/lib/wearing-synced";
import { wearingSignature } from "@/lib/wearing-sync";
import { syncRetryDelay } from "@/lib/sync-retry";
import { sendInParts } from "@/lib/send-parts";
import { syncFlusher, type PushResult } from "@/lib/sync-flusher";
import { ApiError, editorApi, type PlanetProfile } from "@/lib/editor-api";
import type { EntityKind } from "@/types/game-data";
import { currentAccount, recheckAccount, setSignOutSteps } from "./account-store";
import {
  changesBetween,
  hasChanges,
  readDetails,
  withChanges,
  type PlanetChanges,
  type PlanetDetails,
} from "./planet-changes";
import {
  SYNC_KEY,
  claimPlanet,
  dropUnsent,
  planetOwner,
  readUnsent,
  releasePlanet,
  rememberSaved,
  savedDetails,
  somethingUnsent,
  unsentDetails,
} from "./planet-owner";
import { planetPayload } from "./planet-payload";
import { PLAYER_EVENT, setPlayer } from "./player-store";

const PUSH_DELAY = 1500;
const SLOW_RETRY = 60_000;
const NOTE_AFTER = 8000;

export type SyncNotice = "waiting" | "stopped" | "refused" | null;

class NotOurs extends Error {}

const SESSION_REFUSED = [401, 403];

const statusOf = (error: unknown): number => (error instanceof ApiError ? error.status : 0);
const refusesContent = (error: unknown): boolean => statusOf(error) === 422;

function pendingMarks(): number {
  return Object.keys(readFoundPending()).length + Object.keys(readStarsPending()).length;
}

function refusal(error: unknown): PushResult {
  return { ok: false, ...(error instanceof ApiError && error.retryAfter ? { retryAfter: error.retryAfter } : {}) };
}

export function startPlanetSession(userId: string, onNotice: (notice: SyncNotice) => void): () => void {
  let stopped = false;
  let applying = false;
  let adopted = false;
  let failing = false;
  let halted = false;
  let marksRefused = false;
  let wearingSettledAtExit = false;

  const ours = () => {
    const account = currentAccount();
    const someoneElse = account.status === "signedIn" && account.me.user.id !== userId;
    return !stopped && !someoneElse && planetOwner() === userId;
  };

  const forUser = async <T>(request: () => Promise<T>): Promise<T> => {
    if (!ours()) throw new NotOurs();
    const answer = await request();
    if (!ours()) throw new NotOurs();
    return answer;
  };

  const detailsWaiting = () => hasChanges(unsentDetails());
  const showNote = () => {
    if (stopped) return;
    const unsent = (failing || halted) && ours() && somethingUnsent();
    onNotice(unsent ? (halted ? "stopped" : "waiting") : null);
  };

  const adoptFound = (server: Record<string, string>) => {
    applying = true;
    replaceFound(withPending(server, readFoundPending()));
    applying = false;
  };

  const onMarksRefused = () => {
    marksRefused = true;
    onNotice("refused");
  };

  const flushFound = async (leaving: boolean): Promise<PlanetProfile["found"] | null> => {
    const pending = readFoundPending();
    const { add, remove } = foundChanges(pending);
    const batch = Object.fromEntries([...Object.keys(add), ...remove].map((id) => [id, pending[id]]));
    const answer = await sendInParts(batch, {
      send: (part) => forUser(() => editorApi.changeFound(foundChanges(part), leaving)),
      refuses: (error) => !leaving && refusesContent(error),
      onSent: clearFoundPending,
      onRefused: (part) => {
        clearFoundPending(part);
        onMarksRefused();
      },
    });
    return answer?.found ?? null;
  };

  const adoptStars = (server: PlanetProfile["stars"]) => {
    applying = true;
    replaceStars(withStarsPending(server, readStarsPending()));
    applying = false;
  };

  const flushStars = async (leaving: boolean): Promise<NonNullable<PlanetProfile["stars"]> | null> => {
    const pending = readStarsPending();
    const { set, merge } = starChanges(pending);
    const batch = Object.fromEntries(Object.keys({ ...set, ...merge }).map((id) => [id, pending[id]]));
    const answer = await sendInParts(batch, {
      send: (part) => forUser(() => editorApi.changeStars(starChanges(part), leaving)),
      refuses: (error) => !leaving && refusesContent(error),
      onSent: clearStarsPending,
      onRefused: (part) => {
        clearStarsPending(part);
        onMarksRefused();
      },
    });
    return answer?.stars ?? null;
  };

  const apply = (details: PlanetDetails, found: PlanetProfile["found"], stars: PlanetProfile["stars"]) => {
    applying = true;
    setPlanetName(details.name);
    setMyPlanet(details.galaxy);
    replaceFound(withPending(found, readFoundPending()) as Record<string, EntityKind>);
    replaceStars(withStarsPending(stars, readStarsPending()));
    writeDaily(details.daily);
    setCharacter(details.character ?? null);
    setPlayer(details.player);
    applying = false;
  };

  const readServer = async (): Promise<PlanetProfile> => {
    const server = await forUser(editorApi.planet);
    if (server.user !== undefined && server.user !== userId) throw new NotOurs();
    return server;
  };

  const adopt = (server: PlanetProfile, changes: PlanetChanges[]) => {
    const saved = readDetails(server);
    const merged = changes.reduce(withChanges, saved);
    rememberSaved(userId, saved);
    apply(merged, server.found, server.stars);
  };

  const adoptFirst = async () => {
    const server = await readServer();
    const kept = readUnsent(userId);
    restoreFoundPending(kept.found);
    restoreStarsPending(kept.stars);
    adopt(server, [...kept.details, unsentDetails()]);
    dropUnsent(userId);
    adopted = true;
  };

  const saveDetails = async (details: PlanetDetails, leaving: boolean): Promise<PlanetProfile> => {
    const saved = await forUser(() => editorApi.savePlanet(details, leaving));
    rememberSaved(userId, readDetails(details));
    return saved;
  };

  const saveAcceptedDetails = async (sent: PlanetDetails): Promise<PlanetProfile> => {
    const changes = Object.entries(unsentDetails());
    for (const [field, value] of changes.length > 1 ? changes : []) {
      try {
        await saveDetails(withChanges(savedDetails(), { [field]: value }), false);
      } catch (error) {
        if (!refusesContent(error)) throw error;
      }
    }
    const server = await readServer();
    adopt(server, [changesBetween(readDetails(sent), planetPayload())]);
    onNotice("refused");
    return server;
  };

  const flushDetails = async (leaving: boolean): Promise<PlanetProfile | null> => {
    if (!adopted || !detailsWaiting()) return null;
    const sent = planetPayload();
    try {
      return await saveDetails(sent, leaving);
    } catch (error) {
      if (leaving || !refusesContent(error)) throw error;
      return saveAcceptedDetails(sent);
    }
  };

  const push = async (leaving: boolean, retried = false): Promise<PushResult> => {
    try {
      if (!adopted && !leaving) await adoptFirst();
      const sending = leaving
        ? await Promise.all([flushFound(true), flushStars(true), flushDetails(true)])
        : ([await flushFound(false), await flushStars(false), await flushDetails(false)] as const);
      const [found, stars, saved] = sending;
      const foundNow = found ?? saved?.found;
      if (foundNow) adoptFound(foundNow);
      if (stars || saved) adoptStars(stars ?? saved?.stars);
      if (marksRefused) {
        adopt(await readServer(), [unsentDetails()]);
        marksRefused = false;
      }
      if (found || stars || saved) announcePlanetSaved();
      return { ok: true };
    } catch (error) {
      if (error instanceof NotOurs) {
        void checkOwner();
        return { ok: false, halt: true };
      }
      if (leaving || !SESSION_REFUSED.includes(statusOf(error))) return refusal(error);
      const seen = await recheckAccount();
      if (stopped) return { ok: false, halt: true };
      if (!seen.answered) return refusal(error);
      if (!retried) return push(false, true);
      halted = true;
      showNote();
      return { ok: false, halt: true };
    } finally {
      if (adopted && ours()) setSyncedUser(userId);
    }
  };

  const flusher = syncFlusher({
    push: (leaving) => push(leaving),
    leftover: pendingMarks,
    waiting: () => !adopted || marksRefused || detailsWaiting(),
    retryDelay: syncRetryDelay,
    pushDelay: PUSH_DELAY,
    slowRetry: SLOW_RETRY,
    noteAfter: NOTE_AFTER,
    onUnsent: (shown) => {
      failing = shown;
      showNote();
    },
  });

  const onChange = () => {
    if (applying) return;
    showNote();
    flusher.change();
  };

  let checking = false;

  const checkOwner = async () => {
    if (checking || stopped || ours()) return;
    checking = true;
    setSyncedUser(null);
    const seen = await recheckAccount();
    checking = false;
    if (stopped || !seen.answered || seen.userId !== userId) return;
    if (!claimPlanet(userId)) return;
    adopted = false;
    halted = false;
    flusher.resume();
  };

  const onStorage = (event: StorageEvent) => {
    if (event.key === SYNC_KEY || event.key === null) void checkOwner();
  };

  const onOnline = () => {
    void checkOwner();
    flusher.nudge();
  };

  const onVisible = () => {
    void checkOwner();
    if (document.visibilityState === "visible") flusher.nudge();
    else flusher.leave();
  };

  const onPageHide = () => flusher.leave();

  const steps = {
    before: async () => {
      const look = readCharacter();
      wearingSettledAtExit = wearingSettled(userId && look ? wearingSignature(userId, look) : null);
      await flusher.finish();
    },
    after: () => {
      if (wearingSettledAtExit) forgetSynced();
      if (planetOwner() !== userId) return;
      applying = true;
      releasePlanet();
      applying = false;
    },
  };

  window.addEventListener(FOUND_EVENT, onChange);
  window.addEventListener(STARS_EVENT, onChange);
  window.addEventListener(PLANET_EVENT, onChange);
  window.addEventListener(DAILY_EVENT, onChange);
  window.addEventListener(CHARACTER_EVENT, onChange);
  window.addEventListener(PLAYER_EVENT, onChange);
  window.addEventListener("storage", onStorage);
  window.addEventListener("pageshow", onVisible);
  window.addEventListener("online", onOnline);
  window.addEventListener("focus", onVisible);
  window.addEventListener("pagehide", onPageHide);
  document.addEventListener("visibilitychange", onVisible);
  setSignOutSteps(steps);
  claimPlanet(userId);
  void flusher.flush();
  return () => {
    stopped = true;
    setSyncedUser(null);
    setSignOutSteps(null);
    flusher.stop();
    window.removeEventListener("storage", onStorage);
    window.removeEventListener("pageshow", onVisible);
    window.removeEventListener("online", onOnline);
    window.removeEventListener("focus", onVisible);
    window.removeEventListener("pagehide", onPageHide);
    document.removeEventListener("visibilitychange", onVisible);
    window.removeEventListener(FOUND_EVENT, onChange);
    window.removeEventListener(STARS_EVENT, onChange);
    window.removeEventListener(PLANET_EVENT, onChange);
    window.removeEventListener(DAILY_EVENT, onChange);
    window.removeEventListener(CHARACTER_EVENT, onChange);
    window.removeEventListener(PLAYER_EVENT, onChange);
  };
}
