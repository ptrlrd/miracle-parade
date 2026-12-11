import { useEffect, useState } from "react";
import {
  CHARACTER_URL,
  useCharacterManifest,
} from "@/app/components/character/manifest-store";
import { useCharacter } from "@/app/components/character/character-store";
import type { CharacterScene } from "@/app/components/model/character-scene";
import {
  mergeLooks,
  resolveOutfit,
  wearSet,
  type CharacterManifest,
  type Look,
} from "@/lib/character";

const STORAGE_PREFIX = "mp-set-portrait:v1:";
const PORTRAIT_WIDTH = 240;
const PORTRAIT_HEIGHT = 300;

interface Job {
  key: string;
  manifest: CharacterManifest;
  look: Look;
  done: (portrait: string | null) => void;
}

const memory = new Map<string, string>();
const waiting = new Map<string, Promise<string | null>>();
const queue: Job[] = [];
let scene: Promise<CharacterScene | null> | null = null;
let running = false;

function stored(key: string): string | null {
  const known = memory.get(key);
  if (known) return known;
  try {
    const saved = window.localStorage.getItem(STORAGE_PREFIX + key);
    if (saved) memory.set(key, saved);
    return saved;
  } catch {
    return null;
  }
}

function keep(key: string, portrait: string): void {
  memory.set(key, portrait);
  try {
    window.localStorage.setItem(STORAGE_PREFIX + key, portrait);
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

function sceneFor(manifest: CharacterManifest): Promise<CharacterScene | null> {
  scene ??= import("@/app/components/model/character-scene")
    .then(({ CharacterScene }) =>
      CharacterScene.create(hiddenHost(), manifest, CHARACTER_URL, true),
    )
    .catch(() => null);
  return scene;
}

async function work(): Promise<void> {
  if (running) return;
  running = true;
  while (queue.length > 0) {
    const job = queue.shift()!;
    const stage = await sceneFor(job.manifest);
    if (!stage) {
      job.done(null);
      continue;
    }
    try {
      await stage.show(resolveOutfit(job.manifest, job.look));
      const portrait = stage.snapshot();
      keep(job.key, portrait);
      job.done(portrait);
    } catch {
      job.done(null);
    }
  }
  running = false;
}

function portraitOf(
  key: string,
  manifest: CharacterManifest,
  look: Look,
): Promise<string | null> {
  const pending = waiting.get(key);
  if (pending) return pending;
  const made = new Promise<string | null>((done) => {
    queue.push({ key, manifest, look, done });
    void work();
  });
  waiting.set(key, made);
  return made;
}

export function useSetPortrait(setSlug: string): string | null {
  const source = useCharacterManifest();
  const saved = useCharacter();
  const manifest = source.status === "ready" ? source.manifest : null;
  const set = manifest?.sets.find((entry) => entry.slug === setSlug) ?? null;
  const look =
    manifest && set
      ? mergeLooks(manifest, saved, wearSet(manifest, {}, set))
      : null;
  const key = look ? `${setSlug}:${JSON.stringify(look)}` : null;
  const [made, setMade] = useState<{ key: string; portrait: string } | null>(
    null,
  );

  useEffect(() => {
    if (!key || !manifest || !look) return;
    let current = true;
    const known = stored(key);
    const ready = known
      ? Promise.resolve(known)
      : portraitOf(key, manifest, look);
    void ready.then((portrait) => {
      if (current && portrait) setMade({ key, portrait });
    });
    return () => {
      current = false;
    };
  }, [key]); // eslint-disable-line react-hooks/exhaustive-deps

  return made && made.key === key ? made.portrait : null;
}
