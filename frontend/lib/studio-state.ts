import {
  idsFromPicks,
  knownPicks,
  lookFromParams,
  OWN_COLOR,
  publicPiece,
  sameLook,
  wear,
  wearRemembering,
  wearSet,
  withStarter,
  type CharacterManifest,
  type CharacterSet,
  type Look,
  type LookColor,
  type StudioParams,
} from "./character";

export const HISTORY_LIMIT = 50;

export type LookSource =
  | { kind: "set"; slug: string }
  | { kind: "saved"; id: string }
  | { kind: "custom" };

export interface HistoryEntry {
  look: Look;
  source: LookSource;
}

export interface StudioState {
  base: Look;
  baseSource: LookSource;
  look: Look;
  source: LookSource;
  action: string | null;
  past: HistoryEntry[];
  future: HistoryEntry[];
  displaced: Record<string, number>;
}

export type StudioEvent =
  | { type: "wear"; id: number }
  | { type: "takeOff"; slot: string }
  | { type: "takeOffSet"; slug: string }
  | { type: "wearSet"; slug: string; keepFeatures: boolean }
  | { type: "color"; key: LookColor; value: string | null }
  | { type: "random"; seed: number; keepFeatures?: boolean }
  | { type: "load"; look: Look; source: LookSource }
  | { type: "reset" }
  | { type: "discard" }
  | { type: "applied" }
  | { type: "rebase"; base: Look; source: LookSource }
  | { type: "undo" }
  | { type: "redo" }
  | { type: "action"; id: string | null }
  | { type: "revert"; look: Look };

const CUSTOM: LookSource = { kind: "custom" };
const PARTNERS: Record<string, string> = { top: "bottom", bottom: "top" };
const FEATURE_COLORS: LookColor[] = ["hair_color", "eye_color"];

export function featuredSet(manifest: CharacterManifest): CharacterSet | null {
  return manifest.sets[0] ?? null;
}

export function setLook(manifest: CharacterManifest, set: CharacterSet): Look {
  return { pieces: wearSet(manifest, {}, set) };
}

export function baseOf(
  manifest: CharacterManifest,
  saved: Look | null,
): { look: Look; source: LookSource } {
  if (saved) return { look: { ...saved, pieces: knownPicks(manifest, saved.pieces) }, source: CUSTOM };
  if (manifest.ownClothes) return { look: { pieces: {} }, source: CUSTOM };
  const starter = withStarter(manifest, null);
  if (Object.keys(starter.pieces).length > 0) {
    return { look: { ...(starter.skin ? { skin: starter.skin } : {}), pieces: {} }, source: CUSTOM };
  }
  const featured = featuredSet(manifest);
  return featured
    ? { look: setLook(manifest, featured), source: { kind: "set", slug: featured.slug } }
    : { look: { pieces: {} }, source: CUSTOM };
}

export function createStudioState(
  manifest: CharacterManifest,
  saved: Look | null,
  params: Pick<StudioParams, "ids" | "colors" | "full" | "present" | "pose"> | null,
): StudioState {
  const base = baseOf(manifest, saved);
  const fromLink = params?.present ? lookFromParams(manifest, saved, params) : null;
  return {
    base: base.look,
    baseSource: base.source,
    look: fromLink ?? base.look,
    source: fromLink ? CUSTOM : base.source,
    action: params?.pose ?? null,
    past: [],
    future: [],
    displaced: {},
  };
}

export function clothingIds(manifest: CharacterManifest, look: Look): number[] {
  const bodyLook = new Set(manifest.slots.filter((slot) => slot.bodyLook).map((slot) => slot.id));
  const picks = knownPicks(manifest, look.pieces);
  return idsFromPicks(
    manifest,
    Object.fromEntries(Object.entries(picks).filter(([slot]) => !bodyLook.has(slot))),
  );
}

export function wearsExactly(manifest: CharacterManifest, look: Look, set: CharacterSet): boolean {
  const worn = clothingIds(manifest, look);
  const wanted = clothingIds(manifest, setLook(manifest, set));
  return worn.length === wanted.length && wanted.every((id) => worn.includes(id));
}

export function matchingSet(manifest: CharacterManifest, look: Look): CharacterSet | null {
  return manifest.sets.find((set) => wearsExactly(manifest, look, set)) ?? null;
}

export function titleSource(
  manifest: CharacterManifest,
  state: Pick<StudioState, "look" | "source">,
  savedLooks: readonly { id: string; look: Look }[] = [],
): LookSource {
  const { source, look } = state;
  if (source.kind === "saved") {
    const saved = savedLooks.find((entry) => entry.id === source.id);
    if (saved && sameLook(manifest, saved.look, look)) return source;
  }
  if (source.kind === "set") {
    const set = manifest.sets.find((entry) => entry.slug === source.slug);
    if (set && wearsExactly(manifest, look, set)) return source;
  }
  const set = matchingSet(manifest, look);
  return set ? { kind: "set", slug: set.slug } : CUSTOM;
}

export function isDraft(manifest: CharacterManifest, state: Pick<StudioState, "look" | "base">): boolean {
  return !sameLook(manifest, state.look, state.base);
}

export function canApply(manifest: CharacterManifest, look: Look, saved: Look | null): boolean {
  return !saved || !sameLook(manifest, look, saved);
}

function commit(
  manifest: CharacterManifest,
  state: StudioState,
  look: Look,
  source: LookSource,
  displaced: Record<string, number> = state.displaced,
): StudioState {
  if (sameLook(manifest, look, state.look)) return { ...state, look, source, displaced };
  return {
    ...state,
    look,
    source,
    displaced,
    past: [...state.past, { look: state.look, source: state.source }].slice(-HISTORY_LIMIT),
    future: [],
  };
}

function dressInSet(
  manifest: CharacterManifest,
  look: Look,
  set: CharacterSet,
  keepFeatures: boolean,
): Look {
  if (keepFeatures) {
    return { ...look, pieces: wearSet(manifest, knownPicks(manifest, look.pieces), set) };
  }
  const next: Look = { ...look, pieces: wearSet(manifest, {}, set) };
  for (const key of FEATURE_COLORS) delete next[key];
  return next;
}

function isClothing(manifest: CharacterManifest, slot: string): boolean {
  return manifest.slots.some((entry) => entry.id === slot && !entry.bodyLook);
}

function withoutSet(manifest: CharacterManifest, look: Look, set: CharacterSet): Record<string, number> {
  return Object.fromEntries(
    Object.entries(look.pieces).filter(([slot, id]) => !isClothing(manifest, slot) || !set.pieces.includes(id)),
  );
}

export function cameOff(manifest: CharacterManifest, state: StudioState, event: StudioEvent): number[] {
  const before = state.look;
  if (event.type === "wearSet" && matchingSet(manifest, before)) return [];
  const left = knownPicks(manifest, reduceStudio(manifest, state, event).look.pieces);
  return Object.entries(knownPicks(manifest, before.pieces))
    .filter(([slot]) => isClothing(manifest, slot) && !(slot in left))
    .map(([, id]) => id);
}

export type ToggleTarget = { kind: "piece"; id: number } | { kind: "set"; slug: string };

export function toggleEvent(
  manifest: CharacterManifest,
  look: Look,
  target: ToggleTarget,
  keepFeatures: boolean,
): StudioEvent | null {
  if (target.kind === "piece") {
    const piece = publicPiece(manifest, target.id);
    if (!piece) return null;
    return knownPicks(manifest, look.pieces)[piece.slot] === piece.id
      ? { type: "takeOff", slot: piece.slot }
      : { type: "wear", id: piece.id };
  }
  const set = manifest.sets.find((entry) => entry.slug === target.slug);
  if (!set) return null;
  return wearsExactly(manifest, look, set)
    ? { type: "takeOffSet", slug: set.slug }
    : { type: "wearSet", slug: set.slug, keepFeatures };
}

export function newlyChosen(manifest: CharacterManifest, before: Look, after: Look): number[] {
  const had = new Set(Object.values(knownPicks(manifest, before.pieces)));
  return Object.values(knownPicks(manifest, after.pieces)).filter((id) => !had.has(id));
}

export function partnerPiece(manifest: CharacterManifest, slot: string, id: number): number | null {
  const inSlot = (set: CharacterSet | undefined) =>
    set?.pieces.find((other) => manifest.pieces[String(other)]?.slot === slot) ?? null;
  const own = manifest.sets.find((set) => set.pieces.includes(id) && inSlot(set) !== null);
  const found = inSlot(own) ?? inSlot(featuredSet(manifest) ?? undefined);
  if (found !== null) return found;
  const first = Object.values(manifest.pieces)
    .filter((piece) => piece.slot === slot && !piece.starter)
    .sort((a, b) => a.id - b.id)[0];
  return first?.id ?? null;
}

export function completeHalves(
  manifest: CharacterManifest,
  before: Record<string, number>,
  after: Record<string, number>,
  id: number,
): Record<string, number> {
  const piece = manifest.pieces[String(id)];
  const partner = piece ? PARTNERS[piece.slot] : undefined;
  if (!piece || !partner || partner in after || manifest.ownClothes) return after;
  const freed = Object.entries(before).some(([slot, worn]) => {
    if (slot in after && after[slot] === worn) return false;
    return manifest.pieces[String(worn)]?.blocks.includes(partner) ?? false;
  });
  if (!freed) return after;
  const companion = partnerPiece(manifest, partner, id);
  if (companion === null) return after;
  const dressed = wear(manifest, after, companion);
  const kept = Object.entries(after).every(([slot, worn]) => dressed[slot] === worn);
  return kept ? dressed : after;
}

export function pickRandomSet(
  manifest: CharacterManifest,
  look: Look,
  seed: number,
): CharacterSet | null {
  const current = matchingSet(manifest, look);
  const choices = manifest.sets.filter((set) => set.slug !== current?.slug);
  if (choices.length === 0) return null;
  const at = Math.min(choices.length - 1, Math.max(0, Math.floor(seed * choices.length)));
  return choices[at];
}

export function reduceStudio(
  manifest: CharacterManifest,
  state: StudioState,
  event: StudioEvent,
): StudioState {
  switch (event.type) {
    case "wear": {
      const before = knownPicks(manifest, state.look.pieces);
      const worn = wearRemembering(manifest, before, event.id, state.displaced);
      const pieces = completeHalves(manifest, before, worn.picks, event.id);
      return commit(manifest, state, { ...state.look, pieces }, CUSTOM, worn.displaced);
    }
    case "takeOff": {
      const pieces = Object.fromEntries(
        Object.entries(state.look.pieces).filter(([slot]) => slot !== event.slot),
      );
      return commit(manifest, state, { ...state.look, pieces }, CUSTOM);
    }
    case "takeOffSet": {
      const set = manifest.sets.find((entry) => entry.slug === event.slug);
      if (!set) return state;
      const pieces = withoutSet(manifest, state.look, set);
      return commit(manifest, state, { ...state.look, pieces }, CUSTOM, {});
    }
    case "wearSet": {
      const set = manifest.sets.find((entry) => entry.slug === event.slug);
      if (!set) return state;
      const look = dressInSet(manifest, state.look, set, event.keepFeatures);
      return commit(manifest, state, look, { kind: "set", slug: set.slug }, {});
    }
    case "color": {
      const look = { ...state.look };
      if (event.value) look[event.key] = event.value;
      else if (event.key === "skin") delete look.skin;
      else look[event.key] = OWN_COLOR;
      return commit(manifest, state, look, state.source);
    }
    case "random": {
      const set = pickRandomSet(manifest, state.look, event.seed);
      if (!set) return state;
      const look = dressInSet(manifest, state.look, set, event.keepFeatures ?? true);
      return commit(manifest, state, look, { kind: "set", slug: set.slug }, {});
    }
    case "load":
      return commit(manifest, state, event.look, event.source, {});
    case "reset":
    case "discard":
      return commit(manifest, state, state.base, state.baseSource, {});
    case "applied":
      return { ...state, base: state.look, baseSource: state.source };
    case "rebase": {
      const following = !isDraft(manifest, state);
      return {
        ...state,
        base: event.base,
        baseSource: event.source,
        ...(following ? { look: event.base, source: event.source } : {}),
      };
    }
    case "undo": {
      const previous = state.past.at(-1);
      if (!previous) return state;
      return {
        ...state,
        look: previous.look,
        source: previous.source,
        past: state.past.slice(0, -1),
        future: [{ look: state.look, source: state.source }, ...state.future].slice(0, HISTORY_LIMIT),
        displaced: {},
      };
    }
    case "redo": {
      const next = state.future[0];
      if (!next) return state;
      return {
        ...state,
        look: next.look,
        source: next.source,
        past: [...state.past, { look: state.look, source: state.source }].slice(-HISTORY_LIMIT),
        future: state.future.slice(1),
        displaced: {},
      };
    }
    case "revert":
      return revertTo(manifest, state, event.look);
    case "action":
      return state.action === event.id ? state : { ...state, action: event.id };
  }
}

export function isTypingTarget(target: EventTarget | null): boolean {
  if (!target || typeof (target as { closest?: unknown }).closest !== "function") return false;
  const element = target as Element;
  return Boolean(
    element.closest("input, textarea, select, [contenteditable=''], [contenteditable='true']"),
  );
}

export type ShortcutCommand = "undo" | "redo" | null;

export function shortcutOf(event: {
  key: string;
  ctrlKey: boolean;
  metaKey: boolean;
  shiftKey: boolean;
  altKey: boolean;
}): ShortcutCommand {
  if (event.altKey || !(event.ctrlKey || event.metaKey)) return null;
  const key = event.key.toLowerCase();
  if (key === "z") return event.shiftKey ? "redo" : "undo";
  if (key === "y" && event.ctrlKey && !event.shiftKey) return "redo";
  return null;
}

export function revertTo(manifest: CharacterManifest, state: StudioState, shown: Look): StudioState {
  if (sameLook(manifest, state.look, shown)) return state;
  for (let at = state.past.length - 1; at >= 0; at -= 1) {
    const entry = state.past[at];
    if (!sameLook(manifest, entry.look, shown)) continue;
    return { ...state, look: entry.look, source: entry.source, past: state.past.slice(0, at), future: [], displaced: {} };
  }
  return { ...state, look: shown, source: CUSTOM, future: [], displaced: {} };
}
