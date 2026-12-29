import type { CharacterManifest, CharacterPiece, PoseStep } from "@/lib/character";
import { isHeldPiece, isPoseId } from "@/lib/character";

export const ANIM_VERSION = 2;
export const IDLE_GROUP = "idle";
export const ACTION_LOCALES = [
  "eng",
  "jpn",
  "chs",
  "cht",
  "kor",
  "fra",
  "deu",
  "spa",
  "por",
  "rus",
  "tha",
  "vie",
  "ind",
  "tur",
  "ita",
] as const;
const MAX_NAME = 32;
const FILE = /^anim\/[a-z0-9-]{1,24}--[0-9a-f]{8}\.glb$/;

export interface ActionStill {
  pose: PoseStep[];
  hips: [number, number, number] | null;
}

export interface ActionEntry {
  id: string;
  group: string;
  order: number;
  menu: boolean;
  file: string;
  loop: boolean;
  duration: number;
  handheld: "hide" | "show";
  slots: string[];
  official: boolean;
  names: Record<string, string>;
  still: ActionStill | null;
}

export interface AnimIndex {
  fps: number;
  idle: string | null;
  handheldIdle: { default: string | null; pieces: Record<string, string> };
  groups: string[];
  actions: ActionEntry[];
}

export interface ResolvedAction {
  clip: ActionEntry | null;
  rest: ActionEntry | null;
  handheldVisible: boolean;
  still: ActionStill | null;
}

export interface ActionGroup {
  group: string;
  actions: ActionEntry[];
}

type Json = Record<string, unknown>;

function isObject(value: unknown): value is Json {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function finite(value: unknown): value is number {
  return typeof value === "number" && Number.isFinite(value);
}

function readStill(value: unknown): ActionStill | null {
  if (!isObject(value) || !Array.isArray(value.pose)) return null;
  const pose: PoseStep[] = [];
  for (const step of value.pose) {
    if (!isObject(step) || typeof step.bone !== "string" || !step.bone) continue;
    const rotation = step.rotation;
    if (!Array.isArray(rotation) || rotation.length !== 4 || !rotation.every(finite)) continue;
    pose.push({ bone: step.bone, rotation: rotation as PoseStep["rotation"] });
  }
  const hips =
    Array.isArray(value.hips) && value.hips.length === 3 && value.hips.every(finite)
      ? (value.hips as [number, number, number])
      : null;
  return { pose, hips };
}

function readNames(value: unknown): Record<string, string> | null {
  if (!isObject(value)) return null;
  const names: Record<string, string> = {};
  for (const locale of ACTION_LOCALES) {
    const text = value[locale];
    if (typeof text === "string" && text.trim()) names[locale] = text.trim().slice(0, MAX_NAME);
  }
  return names.eng ? names : null;
}

function readAction(raw: unknown, groups: ReadonlySet<string>): ActionEntry | null {
  if (!isObject(raw) || !isPoseId(raw.id)) return null;
  const group = typeof raw.group === "string" ? raw.group : "";
  if (group !== IDLE_GROUP && !groups.has(group)) return null;
  if (typeof raw.file !== "string" || !FILE.test(raw.file)) return null;
  if (!finite(raw.duration) || raw.duration <= 0) return null;
  const names = readNames(raw.names);
  if (!names) return null;
  return {
    id: raw.id,
    group,
    order: finite(raw.order) ? Math.trunc(raw.order) : 0,
    menu: raw.menu !== false,
    file: raw.file,
    loop: raw.loop !== false,
    duration: raw.duration,
    handheld: raw.handheld === "hide" ? "hide" : "show",
    slots: Array.isArray(raw.slots)
      ? raw.slots.filter((slot): slot is string => typeof slot === "string")
      : [],
    official: raw.official === true,
    names,
    still: readStill(raw.still),
  };
}

export function readAnimIndex(raw: unknown): AnimIndex | null {
  if (!isObject(raw) || raw.version !== ANIM_VERSION) return null;
  const groups = Array.isArray(raw.groups)
    ? [...new Set(raw.groups.filter((group): group is string => typeof group === "string" && group !== IDLE_GROUP))]
    : [];
  const known = new Set(groups);
  const actions: ActionEntry[] = [];
  const seen = new Set<string>();
  for (const entry of Array.isArray(raw.actions) ? raw.actions : []) {
    const action = readAction(entry, known);
    if (!action || seen.has(action.id)) continue;
    seen.add(action.id);
    actions.push(action);
  }
  const byId = new Map(actions.map((action) => [action.id, action]));
  const idle = typeof raw.idle === "string" && byId.has(raw.idle) ? raw.idle : null;
  const handheld = isObject(raw.handheldIdle) ? raw.handheldIdle : {};
  const fallback =
    typeof handheld.default === "string" && byId.has(handheld.default) ? handheld.default : null;
  const pieces: Record<string, string> = {};
  if (isObject(handheld.pieces)) {
    for (const [piece, id] of Object.entries(handheld.pieces)) {
      if (/^\d{1,12}$/.test(piece) && typeof id === "string" && byId.has(id)) pieces[piece] = id;
    }
  }
  if (actions.length === 0) return null;
  return {
    fps: finite(raw.fps) && raw.fps > 0 ? raw.fps : 30,
    idle,
    handheldIdle: { default: fallback, pieces },
    groups,
    actions,
  };
}

export function findAction(index: AnimIndex, id: string | null | undefined): ActionEntry | null {
  if (!id) return null;
  return index.actions.find((action) => action.id === id) ?? null;
}

export function actionName(action: ActionEntry, locale: string): string {
  return action.names[locale] ?? action.names.eng ?? action.id;
}

export function effectiveIdle(index: AnimIndex, worn: readonly CharacterPiece[]): ActionEntry | null {
  const held = worn.filter(isHeldPiece);
  for (const piece of held) {
    const mapped = findAction(index, index.handheldIdle.pieces[String(piece.id)]);
    if (mapped) return mapped;
  }
  if (held.length > 0) {
    const fallback = findAction(index, index.handheldIdle.default);
    if (fallback) return fallback;
  }
  return findAction(index, index.idle);
}

export function isMenuAction(index: AnimIndex, id: string | null | undefined): boolean {
  const action = findAction(index, id);
  return Boolean(action && action.menu && action.group !== IDLE_GROUP);
}

export function resolveAction(
  index: AnimIndex,
  worn: readonly CharacterPiece[],
  requested: string | null,
): ResolvedAction {
  const idle = effectiveIdle(index, worn);
  const chosen = isMenuAction(index, requested) ? findAction(index, requested) : null;
  const clip = chosen ?? idle;
  const plainIdle = findAction(index, index.idle);
  return {
    clip,
    rest: clip && !clip.loop && plainIdle?.loop && plainIdle.id !== clip.id ? plainIdle : null,
    handheldVisible: clip ? clip.handheld === "show" : true,
    still: clip?.still ?? idle?.still ?? plainIdle?.still ?? null,
  };
}

export function menuGroups(index: AnimIndex): ActionGroup[] {
  const idle = findAction(index, index.idle);
  const groups: ActionGroup[] = idle ? [{ group: IDLE_GROUP, actions: [idle] }] : [];
  for (const group of index.groups) {
    const actions = index.actions
      .filter((action) => action.group === group && action.menu)
      .sort((a, b) => a.order - b.order || a.id.localeCompare(b.id));
    if (actions.length > 0) groups.push({ group, actions });
  }
  return groups;
}

export function showOffAction(index: AnimIndex, slot: string): ActionEntry | null {
  return (
    menuGroups(index)
      .flatMap((group) => group.actions)
      .find((action) => action.group !== IDLE_GROUP && action.slots.includes(slot)) ?? null
  );
}

export function filterIndex(
  index: AnimIndex,
  allowed: readonly string[],
  { keepIdle = false }: { keepIdle?: boolean } = {},
): AnimIndex {
  const ids = new Set(allowed);
  const actions = index.actions.filter((action) => ids.has(action.id));
  const groups = index.groups.filter((group) => actions.some((action) => action.group === group));
  const idle = keepIdle && index.idle !== null && ids.has(index.idle) ? index.idle : null;
  return { fps: index.fps, idle, handheldIdle: { default: null, pieces: {} }, groups, actions };
}

export function restrictPose(
  manifest: Pick<CharacterManifest, "poses">,
  character: boolean,
  pose: string | null,
): string | null {
  if (!character) return pose;
  return pose !== null && manifest.poses.includes(pose) ? pose : null;
}
