import type { Localized } from "@/types/game-data";

export interface CharacterSlot {
  id: string;
  label: Localized;
  bodyLook: boolean;
}

export interface CharacterPiece {
  id: number;
  file: string;
  ref: string;
  name: Localized;
  slot: string;
  hides: string[];
  attach: string | null;
  blocks: string[];
  hairVariant: string | Record<string, string> | null;
  variants: Record<string, string>;
  gameSlots: number[];
  cover: Record<string, number>;
  parts: Record<string, string>;
  recolor: { material: string; by: "hair" | "eyes" } | null;
}

export interface CharacterSet {
  slug: string;
  name: Localized;
  pieces: number[];
}

export interface CharacterSkin {
  id: string;
  name: Localized;
  color: string;
}

export interface PoseStep {
  bone: string;
  rotation: [number, number, number, number];
}

export interface CharacterManifest {
  body: {
    file: string;
    segments: Record<string, string[]>;
    always: string[];
    skinMaterials: string[];
    pose: PoseStep[];
    handheldPose: PoseStep[];
  };
  slots: CharacterSlot[];
  pieces: Record<string, CharacterPiece>;
  sets: CharacterSet[];
  defaults: Record<string, number>;
  skins: CharacterSkin[];
  defaultSkin: string | null;
  hairColors: CharacterSkin[];
  defaultHairColor: string | null;
  eyeColors: CharacterSkin[];
  defaultEyeColor: string | null;
}

export const LOOK_COLORS = ["skin", "hair_color", "eye_color"] as const;
export type LookColor = (typeof LOOK_COLORS)[number];

export interface Look extends Partial<Record<LookColor, string>> {
  pieces: Record<string, number>;
}

export interface TextureSwap {
  material: string;
  file: string;
}

export interface WornPiece {
  piece: CharacterPiece;
  file: string;
  hiddenParts: string[];
  swap: TextureSwap | null;
}

export interface Outfit {
  worn: WornPiece[];
  skin: CharacterSkin | null;
  baseSkin: CharacterSkin | null;
  pose: PoseStep[];
}

export const OWN_COLOR = "0";
export const EMPTY_LOOK: Look = { pieces: {} };
export const HAIR_SLOT = "hair";
export const STUDIO_PATH = "/tools/outfit-studio";
export const WEAR_PARAM = "wear";
export const POSE_PARAM = "pose";
export const FULL_PARAM = "full";
const POSE_ID = /^[a-z0-9-]{1,24}$/;
const BODY_LOOK_SLOTS = new Set(["hair", "eyes", "eyebrows", "brows", "face", "blush"]);
const MAX_WORN = 32;

type Json = Record<string, unknown>;

function isObject(value: unknown): value is Json {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function strings(value: unknown): string[] {
  return Array.isArray(value)
    ? value.filter((entry) => typeof entry === "string" || typeof entry === "number").map(String)
    : [];
}

function localized(value: unknown, fallback: string): Localized {
  if (typeof value === "string") return { eng: value };
  if (!isObject(value)) return { eng: fallback };
  const out: Localized = {};
  for (const [locale, text] of Object.entries(value)) {
    if (typeof text === "string" && text) (out as Record<string, string>)[locale] = text;
  }
  return Object.keys(out).length > 0 ? out : { eng: fallback };
}

function positiveInt(value: unknown): number | null {
  const number = typeof value === "string" && /^\d+$/.test(value) ? Number(value) : value;
  return typeof number === "number" && Number.isSafeInteger(number) && number > 0 ? number : null;
}

function stringMap(value: unknown): Record<string, string> {
  if (!isObject(value)) return {};
  return Object.fromEntries(
    Object.entries(value).filter((entry): entry is [string, string] => typeof entry[1] === "string"),
  );
}

function numberMap(value: unknown): Record<string, number> {
  if (!isObject(value)) return {};
  return Object.fromEntries(
    Object.entries(value).filter(
      (entry): entry is [string, number] => typeof entry[1] === "number" && Number.isFinite(entry[1]),
    ),
  );
}

function readPose(value: unknown): PoseStep[] {
  const pose: PoseStep[] = [];
  if (!Array.isArray(value)) return pose;
  for (const step of value) {
    if (!isObject(step) || typeof step.bone !== "string" || !Array.isArray(step.rotation)) continue;
    const rotation = step.rotation.slice(0, 4);
    if (rotation.length === 4 && rotation.every((part) => typeof part === "number" && Number.isFinite(part))) {
      pose.push({ bone: step.bone, rotation: rotation as PoseStep["rotation"] });
    }
  }
  return pose;
}

function readSwatches(value: unknown): CharacterSkin[] {
  const swatches: CharacterSkin[] = [];
  if (!Array.isArray(value)) return swatches;
  for (const swatch of value) {
    if (!isObject(swatch) || typeof swatch.color !== "string") continue;
    if (typeof swatch.id !== "string" && typeof swatch.id !== "number") continue;
    if (!/^#[0-9a-f]{6}$/i.test(swatch.color)) continue;
    const id = String(swatch.id);
    swatches.push({ id, name: localized(swatch.name, id), color: swatch.color });
  }
  return swatches;
}

function defaultSwatch(swatches: CharacterSkin[], wanted: unknown, fallback: boolean): string | null {
  const id = typeof wanted === "string" || typeof wanted === "number" ? String(wanted) : null;
  if (swatches.some((swatch) => swatch.id === id)) return id;
  return fallback ? (swatches[0]?.id ?? null) : null;
}

function title(id: string): string {
  return id.charAt(0).toUpperCase() + id.slice(1);
}

function readPiece(key: string, raw: unknown): CharacterPiece | null {
  const id = positiveInt(key);
  if (!id || !isObject(raw)) return null;
  if (typeof raw.file !== "string" || typeof raw.slot !== "string" || !raw.slot) return null;
  const variant = raw.hairVariant;
  return {
    id,
    file: raw.file,
    ref: typeof raw.ref === "string" ? raw.ref : `clothing.${id}`,
    name: localized(raw.name, String(id)),
    slot: raw.slot,
    hides: strings(raw.hides),
    attach: typeof raw.attach === "string" && raw.attach ? raw.attach : null,
    blocks: strings(raw.blocks).filter((slot) => slot !== raw.slot),
    hairVariant:
      typeof variant === "string" && variant
        ? variant
        : isObject(variant)
          ? stringMap(variant)
          : null,
    variants: stringMap(raw.variants),
    gameSlots: Array.isArray(raw.gameSlots)
      ? raw.gameSlots.filter((slot): slot is number => typeof slot === "number")
      : [],
    cover: numberMap(raw.cover),
    parts: stringMap(raw.parts),
    recolor:
      isObject(raw.recolor) &&
      typeof raw.recolor.material === "string" &&
      (raw.recolor.by === "hair" || raw.recolor.by === "eyes")
        ? { material: raw.recolor.material, by: raw.recolor.by }
        : null,
  };
}

export function readManifest(raw: unknown): CharacterManifest | null {
  if (!isObject(raw) || !isObject(raw.body)) return null;
  const body = raw.body;
  const file = body.file;
  if (typeof file !== "string" || !file) return null;

  const pieces: Record<string, CharacterPiece> = {};
  if (isObject(raw.pieces)) {
    for (const [key, value] of Object.entries(raw.pieces)) {
      const piece = readPiece(key, value);
      if (piece) pieces[String(piece.id)] = piece;
    }
  }

  const slots: CharacterSlot[] = [];
  const seen = new Set<string>();
  const addSlot = (id: string, label: unknown, flagged: boolean) => {
    if (!id || seen.has(id)) return;
    seen.add(id);
    slots.push({
      id,
      label: localized(label, title(id)),
      bodyLook: flagged || BODY_LOOK_SLOTS.has(id),
    });
  };
  if (Array.isArray(raw.slots)) {
    for (const slot of raw.slots) {
      if (isObject(slot) && typeof slot.id === "string") {
        addSlot(slot.id, slot.label, slot.body === true || slot.bodyLook === true);
      }
    }
  }
  for (const piece of Object.values(pieces)) addSlot(piece.slot, undefined, false);

  const segments: Record<string, string[]> = {};
  if (isObject(body.segments)) {
    for (const [segment, meshes] of Object.entries(body.segments)) {
      segments[segment] = strings(meshes);
    }
  }

  const sets: CharacterSet[] = [];
  if (Array.isArray(raw.sets)) {
    for (const set of raw.sets) {
      if (!isObject(set) || !Array.isArray(set.pieces)) continue;
      const ids = set.pieces
        .map(positiveInt)
        .filter((id): id is number => id !== null && String(id) in pieces);
      if (ids.length === 0) continue;
      const slug = typeof set.slug === "string" && set.slug ? set.slug : ids.join("-");
      sets.push({ slug, name: localized(set.name, slug), pieces: ids });
    }
  }

  const defaults: Record<string, number> = {};
  if (isObject(raw.defaults)) {
    for (const [slot, value] of Object.entries(raw.defaults)) {
      const id = positiveInt(value);
      if (id && pieces[String(id)]?.slot === slot) defaults[slot] = id;
    }
  }

  const skins = readSwatches(raw.skins);
  const hairColors = readSwatches(raw.hairColors);
  const eyeColors = readSwatches(raw.eyeColors);

  return {
    body: {
      file,
      segments,
      always: strings(body.always),
      skinMaterials: strings(body.skinMaterials),
      pose: readPose(body.pose),
      handheldPose: readPose(body.handheldPose),
    },
    slots,
    pieces,
    sets,
    defaults,
    skins,
    defaultSkin: defaultSwatch(skins, raw.defaultSkin, true),
    hairColors,
    defaultHairColor: defaultSwatch(hairColors, raw.defaultHairColor, false),
    eyeColors,
    defaultEyeColor: defaultSwatch(eyeColors, raw.defaultEyeColor, false),
  };
}

function pieceIn(manifest: CharacterManifest, slot: string, id: number | undefined): CharacterPiece | null {
  const piece = id === undefined ? undefined : manifest.pieces[String(id)];
  return piece && piece.slot === slot ? piece : null;
}

export function knownPicks(manifest: CharacterManifest, picks: Record<string, number>): Record<string, number> {
  const chosen = new Map<string, CharacterPiece>();
  for (const slot of manifest.slots) {
    const piece = pieceIn(manifest, slot.id, picks[slot.id]);
    if (piece) chosen.set(slot.id, piece);
  }
  for (const piece of [...chosen.values()]) {
    if (chosen.get(piece.slot) !== piece) continue;
    for (const blocked of piece.blocks) chosen.delete(blocked);
  }
  return Object.fromEntries([...chosen].map(([slot, piece]) => [slot, piece.id]));
}

function chosenSwatch(
  swatches: CharacterSkin[],
  wanted: string | undefined,
  fallback: string | null,
): string | null {
  if (wanted === OWN_COLOR) return null;
  return swatches.some((swatch) => swatch.id === wanted) ? (wanted ?? null) : fallback;
}

export function resolveOutfit(manifest: CharacterManifest, look: Look): Outfit {
  const picks = knownPicks(manifest, look.pieces);
  const chosen = new Map<string, CharacterPiece>();
  const blocked = new Set<string>();
  for (const slot of manifest.slots) {
    const piece = pieceIn(manifest, slot.id, picks[slot.id]);
    if (!piece) continue;
    chosen.set(slot.id, piece);
    for (const other of piece.blocks) blocked.add(other);
  }
  for (const slot of manifest.slots) {
    if (chosen.has(slot.id) || blocked.has(slot.id)) continue;
    const piece = pieceIn(manifest, slot.id, manifest.defaults[slot.id]);
    if (!piece || piece.blocks.some((other) => chosen.has(other))) continue;
    chosen.set(slot.id, piece);
    for (const other of piece.blocks) blocked.add(other);
  }

  const hair = chosen.get(HAIR_SLOT);
  let hairFile = hair?.file;
  if (hair) {
    for (const piece of chosen.values()) {
      const variant = piece.hairVariant;
      if (!variant || piece === hair) continue;
      const file =
        typeof variant === "string"
          ? (hair.variants[variant] ?? (/[/.]/.test(variant) ? variant : undefined))
          : variant[String(hair.id)];
      if (file) hairFile = file;
    }
  }

  const all = [...chosen.values()];
  const colors = {
    hair: chosenSwatch(manifest.hairColors, look.hair_color, manifest.defaultHairColor),
    eyes: chosenSwatch(manifest.eyeColors, look.eye_color, manifest.defaultEyeColor),
  };
  const worn = manifest.slots.flatMap((slot) => {
    const piece = chosen.get(slot.id);
    if (!piece) return [];
    const hiddenParts = Object.entries(piece.parts)
      .filter(([, region]) =>
        all.some((other) => other !== piece && (other.cover[region] ?? 0) > (piece.cover[region] ?? 0)),
      )
      .map(([mesh]) => mesh);
    const dye = piece.recolor ? colors[piece.recolor.by] : null;
    const swap =
      piece.recolor && dye
        ? {
            material: piece.recolor.material,
            file: `p/t/${piece.id}.${piece.recolor.by === "hair" ? "h" : "e"}${dye}.webp`,
          }
        : null;
    return [{ piece, file: piece === hair && hairFile ? hairFile : piece.file, hiddenParts, swap }];
  });
  const held = all.some((piece) => piece.attach !== null);
  const pose =
    held && manifest.body.handheldPose.length > 0 ? manifest.body.handheldPose : manifest.body.pose;
  const skinId = look.skin ?? manifest.defaultSkin;
  const skin =
    manifest.skins.find((entry) => entry.id === skinId) ??
    manifest.skins.find((entry) => entry.id === manifest.defaultSkin) ??
    null;
  const baseSkin = manifest.skins.find((entry) => entry.id === manifest.defaultSkin) ?? null;
  return { worn, skin, baseSkin, pose };
}

export function hiddenSegments(pieces: readonly CharacterPiece[]): Set<string> {
  return new Set(pieces.flatMap((piece) => piece.hides));
}

export function hiddenMeshes(manifest: CharacterManifest, pieces: readonly CharacterPiece[]): Set<string> {
  const always = new Set(manifest.body.always);
  const hidden = new Set<string>();
  for (const segment of hiddenSegments(pieces)) {
    for (const mesh of manifest.body.segments[segment] ?? []) {
      if (!always.has(mesh)) hidden.add(mesh);
    }
  }
  return hidden;
}

export function wear(manifest: CharacterManifest, picks: Record<string, number>, id: number): Record<string, number> {
  const piece = manifest.pieces[String(id)];
  if (!piece) return picks;
  const next: Record<string, number> = {};
  for (const [slot, worn] of Object.entries(picks)) {
    const other = manifest.pieces[String(worn)];
    if (slot === piece.slot || piece.blocks.includes(slot)) continue;
    if (other?.blocks.includes(piece.slot)) continue;
    if (other?.gameSlots.some((slot) => piece.gameSlots.includes(slot))) continue;
    next[slot] = worn;
  }
  next[piece.slot] = piece.id;
  return next;
}

export function takeOff(picks: Record<string, number>, slot: string): Record<string, number> {
  return Object.fromEntries(Object.entries(picks).filter(([key]) => key !== slot));
}

export function picksFromIds(manifest: CharacterManifest, ids: readonly number[]): Record<string, number> {
  return ids.reduce<Record<string, number>>((picks, id) => wear(manifest, picks, id), {});
}

export function idsFromPicks(manifest: CharacterManifest, picks: Record<string, number>): number[] {
  const known = knownPicks(manifest, picks);
  return manifest.slots.flatMap((slot) => (slot.id in known ? [known[slot.id]] : []));
}

export function wearSet(
  manifest: CharacterManifest,
  picks: Record<string, number>,
  set: CharacterSet,
): Record<string, number> {
  const kept = Object.fromEntries(
    Object.entries(picks).filter(([slot]) => manifest.slots.find((entry) => entry.id === slot)?.bodyLook),
  );
  return set.pieces.reduce((next, id) => wear(manifest, next, id), kept);
}

export function wearsSet(picks: Record<string, number>, set: CharacterSet): boolean {
  const worn = new Set(Object.values(picks));
  return set.pieces.every((id) => worn.has(id));
}

export function isOptional(manifest: CharacterManifest, slot: string): boolean {
  return !(slot in manifest.defaults);
}

export function encodeWear(ids: readonly number[]): string {
  return ids.join(".");
}

export function decodeWear(text: string | null | undefined): number[] {
  if (!text) return [];
  const ids: number[] = [];
  for (const part of text.split(/[^0-9]+/)) {
    const id = part.length <= 12 ? positiveInt(part) : null;
    if (id && !ids.includes(id)) ids.push(id);
    if (ids.length >= MAX_WORN) break;
  }
  return ids;
}

export interface StudioLinkOptions {
  pose?: string | null;
  full?: boolean;
}

export function studioHref(
  ids: readonly number[],
  colors: LookColors = {},
  options: StudioLinkOptions = {},
): string {
  return `${STUDIO_PATH}${studioSearch(ids, colors, options)}`;
}

export function isPoseId(value: unknown): value is string {
  return typeof value === "string" && POSE_ID.test(value);
}

export function clothingNumber(ref: string | undefined): number | null {
  const match = ref ? /^clothing\.(\d{1,12})$/.exec(ref) : null;
  return match ? positiveInt(match[1]) : null;
}

export function readLook(raw: unknown): Look | null {
  if (!isObject(raw)) return null;
  const pieces: Record<string, number> = {};
  if (isObject(raw.pieces)) {
    for (const [slot, value] of Object.entries(raw.pieces)) {
      const id = positiveInt(value);
      if (id && /^[a-z][a-z0-9_-]{0,23}$/.test(slot)) pieces[slot] = id;
    }
  }
  const colors = readColors((key) => raw[key]);
  if (Object.keys(pieces).length === 0 && Object.keys(colors).length === 0) return null;
  return { pieces, ...colors };
}

export type LookColors = Partial<Record<LookColor, string>>;

const COLOR_PARAMS: Record<LookColor, string> = { skin: "skin", hair_color: "hair", eye_color: "eye" };

function readColors(value: (key: LookColor) => unknown): LookColors {
  const colors: LookColors = {};
  for (const key of LOOK_COLORS) {
    const text = value(key);
    if (typeof text === "string" && /^[\w-]{1,24}$/.test(text)) colors[key] = text;
  }
  return colors;
}

export function colorsOf(look: Look | null): LookColors {
  return look ? readColors((key) => look[key]) : {};
}

export function decodeColors(search: string): LookColors {
  const params = new URLSearchParams(search);
  return readColors((key) => params.get(COLOR_PARAMS[key]) ?? undefined);
}

export function studioSearch(
  ids: readonly number[],
  colors: LookColors = {},
  { pose = null, full = false }: StudioLinkOptions = {},
): string {
  const params = new URLSearchParams();
  if (ids.length > 0) params.set(WEAR_PARAM, encodeWear(ids));
  for (const key of LOOK_COLORS) {
    const value = colors[key];
    if (value) params.set(COLOR_PARAMS[key], value);
  }
  if (isPoseId(pose)) params.set(POSE_PARAM, pose);
  if (full) params.set(FULL_PARAM, "1");
  const text = params.toString();
  return text ? `?${text}` : "";
}

export interface StudioParams {
  ids: number[];
  colors: LookColors;
  pose: string | null;
  full: boolean;
  present: boolean;
}

export function decodeStudioParams(search: string): StudioParams {
  const params = new URLSearchParams(search);
  const ids = decodeWear(params.get(WEAR_PARAM));
  const colors = decodeColors(search);
  const pose = params.get(POSE_PARAM);
  const full = params.get(FULL_PARAM) === "1";
  return {
    ids,
    colors,
    pose: isPoseId(pose) ? pose : null,
    full,
    present: ids.length > 0 || Object.keys(colors).length > 0 || full,
  };
}

function swatchesFor(manifest: CharacterManifest, key: LookColor): CharacterSkin[] {
  return key === "skin" ? manifest.skins : key === "hair_color" ? manifest.hairColors : manifest.eyeColors;
}

export function linkHasUnknownParts(manifest: CharacterManifest, search: string): boolean {
  const params = new URLSearchParams(search);
  const wearText = params.get(WEAR_PARAM);
  if (wearText !== null) {
    const ids = decodeWear(wearText);
    if (ids.length === 0 && wearText.trim() !== "") return true;
    if (ids.some((id) => !(String(id) in manifest.pieces))) return true;
  }
  for (const key of LOOK_COLORS) {
    const value = params.get(COLOR_PARAMS[key]);
    if (value === null || value === OWN_COLOR) continue;
    if (!swatchesFor(manifest, key).some((swatch) => swatch.id === value)) return true;
  }
  const pose = params.get(POSE_PARAM);
  return pose !== null && !isPoseId(pose);
}

export function lookFromParams(
  manifest: CharacterManifest,
  base: Look | null,
  params: Pick<StudioParams, "ids" | "colors" | "full">,
): Look {
  const picks = picksFromIds(manifest, params.ids);
  return mergeLooks(manifest, params.full ? null : base, picks, params.colors);
}

function effectiveColor(
  swatches: CharacterSkin[],
  wanted: string | undefined,
  fallback: string | null,
): string | null {
  return chosenSwatch(swatches, wanted, fallback);
}

export function effectiveColors(manifest: CharacterManifest, look: Look): Record<LookColor, string | null> {
  return {
    skin: effectiveColor(manifest.skins, look.skin, manifest.defaultSkin),
    hair_color: effectiveColor(manifest.hairColors, look.hair_color, manifest.defaultHairColor),
    eye_color: effectiveColor(manifest.eyeColors, look.eye_color, manifest.defaultEyeColor),
  };
}

export function fullColors(manifest: CharacterManifest, look: Look): LookColors {
  const chosen = effectiveColors(manifest, look);
  const defaults = effectiveColors(manifest, EMPTY_LOOK);
  const colors: LookColors = {};
  for (const key of LOOK_COLORS) {
    if (chosen[key] === defaults[key]) continue;
    colors[key] = chosen[key] ?? OWN_COLOR;
  }
  return colors;
}

export function fullSearch(manifest: CharacterManifest, look: Look, pose: string | null = null): string {
  return studioSearch(idsFromPicks(manifest, look.pieces), fullColors(manifest, look), {
    pose,
    full: true,
  });
}

export function sameLook(manifest: CharacterManifest, a: Look | null, b: Look | null): boolean {
  if (!a || !b) return a === b;
  const left = idsFromPicks(manifest, a.pieces);
  const right = idsFromPicks(manifest, b.pieces);
  if (left.length !== right.length || left.some((id, at) => id !== right[at])) return false;
  const one = effectiveColors(manifest, a);
  const two = effectiveColors(manifest, b);
  return LOOK_COLORS.every((key) => one[key] === two[key]);
}

export interface Displaced {
  picks: Record<string, number>;
  displaced: Record<string, number>;
}

function overlaps(a: readonly number[], b: readonly number[]): boolean {
  return a.some((slot) => b.includes(slot));
}

export function wearRemembering(
  manifest: CharacterManifest,
  picks: Record<string, number>,
  id: number,
  displaced: Record<string, number>,
): Displaced {
  const piece = manifest.pieces[String(id)];
  if (!piece) return { picks, displaced };
  let next = wear(manifest, picks, id);
  const memory = { ...displaced };
  delete memory[piece.slot];
  const removed = Object.entries(picks).filter(
    ([slot, worn]) => slot !== piece.slot && next[slot] !== worn,
  );
  for (const [slot, worn] of removed) memory[slot] = worn;
  for (const [goneSlot, goneId] of removed) {
    const gone = manifest.pieces[String(goneId)];
    if (!gone) continue;
    for (const [slot, kept] of Object.entries(memory)) {
      if (slot === goneSlot || slot === piece.slot || slot in next) continue;
      const half = manifest.pieces[String(kept)];
      if (!half || half.slot !== slot) continue;
      if (!gone.blocks.includes(slot) && !overlaps(gone.gameSlots, half.gameSlots)) continue;
      const tried = wear(manifest, next, kept);
      if (tried[piece.slot] !== piece.id) continue;
      next = tried;
      delete memory[slot];
    }
  }
  return { picks: next, displaced: memory };
}

export function mergeLooks(
  manifest: CharacterManifest,
  base: Look | null,
  picks: Record<string, number>,
  colors: LookColors = {},
): Look {
  const pieces = idsFromPicks(manifest, picks).reduce(
    (next, id) => wear(manifest, next, id),
    base ? knownPicks(manifest, base.pieces) : {},
  );
  return { pieces, ...colorsOf(base), ...colors };
}
