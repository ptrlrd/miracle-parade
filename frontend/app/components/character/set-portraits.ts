import { useEffect, useState } from "react";
import { useCharacter } from "@/app/components/character/character-store";
import {
  CHARACTER_URL,
  useCharacterManifest,
} from "@/app/components/character/manifest-store";
import type { CharacterScene } from "@/app/components/model/character-scene";
import {
  colorsOf,
  knownPicks,
  LOOK_COLORS,
  resolveOutfit,
  wearSet,
  type CharacterManifest,
  type Look,
} from "@/lib/character";

const PREFIX = "mp-set-portrait:";
const STORAGE_PREFIX = `${PREFIX}v2:`;
const INDEX_KEY = `${PREFIX}index`;
const MAX_KEPT = 60;
const IDLE_RELEASE = 30_000;
const PORTRAIT_WIDTH = 240;
const PORTRAIT_HEIGHT = 300;
const SNAPSHOT = { width: 360, height: 450, type: "image/webp", quality: 0.82 };
const SHORTEST_PORTRAIT = 1200;
const ATTEMPTS = 3;
const RETRY_DELAY = 1500;

interface Job {
  key: string;
  manifest: CharacterManifest;
  look: Look;
  attempts: number;
  done: (portrait: string | null) => void;
}

interface Hidden {
  host: HTMLDivElement;
  scene: Promise<CharacterScene | null>;
  manifest: CharacterManifest;
}

const memory = new Map<string, string>();
const waiting = new Map<string, Promise<string | null>>();
const queue: Job[] = [];
let hidden: Hidden | null = null;
let running = false;
let releaseTimer = 0;
let purgedFor: string | null = null;

function readIndex(): string[] {
  try {
    const raw = JSON.parse(window.localStorage.getItem(INDEX_KEY) ?? "[]") as unknown;
    return Array.isArray(raw) ? raw.filter((key): key is string => typeof key === "string") : [];
  } catch {
    return [];
  }
}

function writeIndex(keys: readonly string[]): void {
  try {
    window.localStorage.setItem(INDEX_KEY, JSON.stringify(keys));
  } catch {
    return;
  }
}

function purge(version: string): void {
  if (purgedFor === version) return;
  purgedFor = version;
  try {
    const current = `${STORAGE_PREFIX}${version}:`;
    const stale: string[] = [];
    for (let at = 0; at < window.localStorage.length; at++) {
      const key = window.localStorage.key(at);
      if (key && key.startsWith(PREFIX) && key !== INDEX_KEY && !key.startsWith(current)) stale.push(key);
    }
    for (const key of stale) window.localStorage.removeItem(key);
    writeIndex(readIndex().filter((key) => key.startsWith(current)));
  } catch {
    return;
  }
}

function stored(key: string): string | null {
  const known = memory.get(key);
  if (known) return known;
  try {
    const saved = window.localStorage.getItem(key);
    if (saved) memory.set(key, saved);
    return saved;
  } catch {
    return null;
  }
}

function keep(key: string, portrait: string): void {
  memory.set(key, portrait);
  try {
    const index = [...readIndex().filter((entry) => entry !== key), key];
    while (index.length > MAX_KEPT) {
      const oldest = index.shift();
      if (oldest) window.localStorage.removeItem(oldest);
    }
    for (let attempt = 0; attempt < 4; attempt++) {
      try {
        window.localStorage.setItem(key, portrait);
        writeIndex(index);
        return;
      } catch {
        const oldest = index.shift();
        if (!oldest || oldest === key) return;
        window.localStorage.removeItem(oldest);
      }
    }
  } catch {
    return;
  }
}

function hiddenHost(): HTMLDivElement {
  const host = document.createElement("div");
  host.setAttribute("aria-hidden", "true");
  Object.assign(host.style, {
    position: "fixed",
    left: "-10000px",
    top: "0",
    width: `${PORTRAIT_WIDTH}px`,
    height: `${PORTRAIT_HEIGHT}px`,
    pointerEvents: "none",
  });
  document.body.appendChild(host);
  return host;
}

function release(): void {
  const gone = hidden;
  hidden = null;
  if (!gone) return;
  void gone.scene.then((scene) => {
    scene?.dispose();
    gone.host.remove();
  });
}

function sceneFor(manifest: CharacterManifest): Promise<CharacterScene | null> {
  if (hidden && hidden.manifest !== manifest) release();
  if (!hidden) {
    const host = hiddenHost();
    hidden = {
      host,
      manifest,
      scene: import("@/app/components/model/character-scene")
        .then(({ CharacterScene }) =>
          CharacterScene.create(host, manifest, CHARACTER_URL, { still: true, autoRotate: false }),
        )
        .catch(() => null),
    };
  }
  return hidden.scene;
}

function retry(job: Job): boolean {
  if (job.attempts + 1 >= ATTEMPTS) return false;
  release();
  window.setTimeout(() => {
    queue.push({ ...job, attempts: job.attempts + 1 });
    void work();
  }, RETRY_DELAY * (job.attempts + 1));
  return true;
}

async function work(): Promise<void> {
  if (running) return;
  running = true;
  window.clearTimeout(releaseTimer);
  while (queue.length > 0) {
    const job = queue.shift()!;
    const stage = await sceneFor(job.manifest);
    if (!stage) {
      if (!retry(job)) job.done(null);
      continue;
    }
    try {
      await stage.show(resolveOutfit(job.manifest, job.look));
      const portrait = stage.snapshot(SNAPSHOT);
      if (portrait.length < SHORTEST_PORTRAIT) throw new Error("The portrait came out blank.");
      keep(job.key, portrait);
      job.done(portrait);
    } catch {
      if (!retry(job)) job.done(null);
    }
  }
  running = false;
  releaseTimer = window.setTimeout(release, IDLE_RELEASE);
}

function portraitOf(key: string, manifest: CharacterManifest, look: Look): Promise<string | null> {
  const pending = waiting.get(key);
  if (pending) return pending;
  const made = new Promise<string | null>((done) => {
    queue.push({
      key,
      manifest,
      look,
      attempts: 0,
      done: (portrait) => {
        waiting.delete(key);
        done(portrait);
      },
    });
    void work();
  });
  waiting.set(key, made);
  return made;
}

function featuresOf(manifest: CharacterManifest, saved: Look | null): Look {
  if (!saved) return { pieces: {} };
  const bodyLook = new Set(manifest.slots.filter((slot) => slot.bodyLook).map((slot) => slot.id));
  const pieces = Object.fromEntries(
    Object.entries(knownPicks(manifest, saved.pieces)).filter(([slot]) => bodyLook.has(slot)),
  );
  return { pieces, ...colorsOf(saved) };
}

function featureKey(features: Look): string {
  const picks = Object.keys(features.pieces)
    .sort()
    .map((slot) => features.pieces[slot]);
  const colors = LOOK_COLORS.map((key) => features[key] ?? "");
  const text = [...picks, ...colors].join(".");
  return /^\.*$/.test(text) ? "base" : text;
}

export function portraitKey(version: string, setSlug: string, features = "base"): string {
  return `${STORAGE_PREFIX}${version}:${setSlug}:${features}`;
}

export interface SetPortraitState {
  src: string | null;
  failed: boolean;
}

export function useSetPortrait(setSlug: string, wanted = true): SetPortraitState {
  const source = useCharacterManifest();
  const saved = useCharacter();
  const manifest = source.status === "ready" ? source.manifest : null;
  const version = source.status === "ready" ? source.version : null;
  const features = manifest ? featuresOf(manifest, saved) : null;
  const featuresId = features ? featureKey(features) : "base";
  const key = version ? portraitKey(version, setSlug, featuresId) : null;
  const [made, setMade] = useState<{ key: string; portrait: string | null } | null>(null);

  useEffect(() => {
    if (!key || !manifest || !version || !features) return;
    purge(version);
    const set = manifest.sets.find((entry) => entry.slug === setSlug);
    if (!set) return;
    const known = stored(key);
    if (!known && !wanted) return;
    let current = true;
    const ready = known
      ? Promise.resolve(known)
      : portraitOf(key, manifest, { ...features, pieces: wearSet(manifest, features.pieces, set) });
    void ready.then((portrait) => {
      if (current) setMade({ key, portrait });
    });
    return () => {
      current = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key, manifest, version, setSlug, wanted]);

  const mine = made && made.key === key ? made : null;
  return { src: mine?.portrait ?? null, failed: Boolean(mine && !mine.portrait) };
}

export function useInView(element: Element | null, margin = "240px"): boolean {
  const [seen, setSeen] = useState(false);
  useEffect(() => {
    if (!element || seen) return;
    const watcher = new IntersectionObserver(
      (entries) => {
        if (entries.some((entry) => entry.isIntersecting)) setSeen(true);
      },
      { rootMargin: margin },
    );
    watcher.observe(element);
    return () => watcher.disconnect();
  }, [element, margin, seen]);
  return seen;
}
