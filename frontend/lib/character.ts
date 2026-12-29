import type { Localized } from "@/types/game-data";
import { openLink, sealLink, MalformedLink, type ByteReader, type ByteWriter } from "./packed-link";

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
  fit: number[] | null;
  starter: boolean;
}

export interface CharacterSet {
  slug: string;
  name: Localized;
  pieces: number[];
  total?: number;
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

export interface Retarget {
  rotations: Record<string, [number, number, number, number]>;
  hips: number;
}

export interface CharacterManifest {
  body: {
    file: string;
    segments: Record<string, string[]>;
    always: string[];
    skinMaterials: string[];
    pose: PoseStep[];
    handheldPose: PoseStep[];
    retarget: Retarget | null;
    stance?: PoseStep[];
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
  poses: string[];
  ownClothes?: boolean;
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

export function isHeldPiece(piece: Pick<CharacterPiece, "attach" | "slot">): boolean {
  return piece.attach !== null && piece.slot === "handheld";
}

export interface Outfit {
  worn: WornPiece[];
  skin: CharacterSkin | null;
  baseSkin: CharacterSkin | null;
  pose: PoseStep[];
}

export const OWN_COLOR = "0";
export const EMPTY_LOOK: Look = { pieces: {} };
export const STARTER_PIECE_IDS: readonly number[] = [60372, 60386, 60387, 60388, 60536, 60381];
export const STARTER_SKIN = "1";
const COVER_SLOTS = ["top", "bottom", "shoes", "socks"];
export const HAIR_SLOT = "hair";
export const STUDIO_PATH = "/tools/outfit-studio";
export const WEAR_PARAM = "wear";
export const POSE_PARAM = "pose";
export const FULL_PARAM = "full";
export const LOOK_PARAM = "l";
export const LOOK_LINK_VERSION = 1;
const POSE_ID = /^[a-z0-9-]{1,24}$/;
const BODY_LOOK_SLOTS = new Set(["hair", "eyes", "eyebrows", "brows", "face", "blush"]);
const MAX_WORN = 32;
const FIT_LENGTH = 16;
const MAX_PIECE_ID = 999_999_999_999;
const COLOR_ID = /^[\w-]{1,24}$/;
const MAX_COLOR_LENGTH = 24;
const MAX_POSE_LENGTH = 24;
const FULL_FLAG = 1;
const POSE_FLAG = 16;
const COLOR_FLAGS: Record<LookColor, number> = { skin: 2, hair_color: 4, eye_color: 8 };
const KNOWN_FLAGS = 31;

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

function readRetarget(value: unknown): Retarget | null {
  if (!isObject(value) || !isObject(value.rotations)) return null;
  const hips = value.hips;
  if (typeof hips !== "number" || !Number.isFinite(hips) || hips <= 0) return null;
  const rotations: Retarget["rotations"] = {};
  for (const [bone, rotation] of Object.entries(value.rotations)) {
    if (!Array.isArray(rotation) || rotation.length !== 4 || !rotation.every((part) => typeof part === "number" && Number.isFinite(part))) continue;
    rotations[bone] = rotation as [number, number, number, number];
  }
  return { rotations, hips };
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

function readFit(value: unknown): number[] | null {
  if (!Array.isArray(value) || value.length !== FIT_LENGTH) return null;
  return value.every((part) => typeof part === "number" && Number.isFinite(part)) ? (value as number[]) : null;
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
    fit: readFit(raw.fit),
    starter: raw.starter === true,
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
        .filter((id): id is number => id !== null && pieces[String(id)] !== undefined && !pieces[String(id)].starter);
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
      retarget: readRetarget(body.retarget),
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
    poses: [...new Set(strings(raw.poses).filter(isPoseId))],
  };
}

export function publicPiece(manifest: CharacterManifest, id: number | undefined): CharacterPiece | null {
  const piece = id === undefined ? undefined : manifest.pieces[String(id)];
  return piece && !piece.starter ? piece : null;
}

function pieceIn(manifest: CharacterManifest, slot: string, id: number | undefined): CharacterPiece | null {
  const piece = publicPiece(manifest, id);
  return piece && piece.slot === slot ? piece : null;
}

function defaultIn(manifest: CharacterManifest, slot: string): CharacterPiece | null {
  const id = manifest.defaults[slot];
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

function starterPicks(manifest: CharacterManifest): Record<string, number> {
  const picks: Record<string, number> = {};
  for (const id of STARTER_PIECE_IDS) {
    const piece = manifest.pieces[String(id)];
    if (piece && !(piece.slot in picks)) picks[piece.slot] = id;
  }
  return picks;
}

export function withStarter(manifest: CharacterManifest, look: Look | null): Look {
  const starter = starterPicks(manifest);
  const skin = manifest.skins.some((entry) => entry.id === STARTER_SKIN) ? STARTER_SKIN : undefined;
  if (!look) return { ...(skin ? { skin } : {}), pieces: knownPicks(manifest, starter) };
  const picks = knownPicks(manifest, look.pieces);
  if (Object.keys(picks).length === 0) {
    return { ...look, skin: look.skin ?? skin, pieces: knownPicks(manifest, starter) };
  }
  const blocked = new Set<string>();
  for (const id of Object.values(picks)) {
    for (const slot of manifest.pieces[String(id)]?.blocks ?? []) blocked.add(slot);
  }
  const filled = { ...picks };
  for (const slot of COVER_SLOTS) {
    if (slot in filled || blocked.has(slot) || !(slot in starter)) continue;
    filled[slot] = starter[slot];
    for (const other of manifest.pieces[String(starter[slot])]?.blocks ?? []) blocked.add(other);
  }
  return { ...look, pieces: filled };
}

export function resolveOutfit(manifest: CharacterManifest, saved: Look): Outfit {
  const look = withStarter(manifest, saved);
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
    const piece = defaultIn(manifest, slot.id);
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
  const held = all.some(isHeldPiece);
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
  const piece = publicPiece(manifest, id);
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

export interface PackedLook {
  ids: number[];
  colors: LookColors;
  pose: string | null;
  full: boolean;
}

function canonicalIds(ids: readonly number[]): number[] | null {
  const sorted = [...new Set(ids)].sort((a, b) => a - b);
  if (sorted.length > MAX_WORN) return null;
  return sorted.every((id) => Number.isSafeInteger(id) && id > 0 && id <= MAX_PIECE_ID) ? sorted : null;
}

function writeLook(writer: ByteWriter, look: PackedLook, ids: readonly number[]): void {
  let flags = look.full ? FULL_FLAG : 0;
  for (const key of LOOK_COLORS) if (look.colors[key] !== undefined) flags |= COLOR_FLAGS[key];
  if (look.pose !== null) flags |= POSE_FLAG;
  writer.byte(flags).varint(ids.length);
  ids.forEach((id, at) => writer.varint(at === 0 ? id - 1 : id - ids[at - 1] - 1));
  for (const key of LOOK_COLORS) {
    const value = look.colors[key];
    if (value !== undefined) writer.token(value);
  }
  if (look.pose !== null) writer.varint(look.pose.length).ascii(look.pose);
}

function readLookBytes(reader: ByteReader): PackedLook {
  const flags = reader.byte();
  if ((flags & ~KNOWN_FLAGS) !== 0) throw new MalformedLink("flags");
  const count = reader.bounded(MAX_WORN);
  const ids: number[] = [];
  for (let at = 0; at < count; at += 1) {
    const id = (at === 0 ? 0 : ids[at - 1]) + reader.varint() + 1;
    if (id > MAX_PIECE_ID) throw new MalformedLink("piece id");
    ids.push(id);
  }
  const colors: LookColors = {};
  for (const key of LOOK_COLORS) {
    if (flags & COLOR_FLAGS[key]) colors[key] = reader.token(MAX_COLOR_LENGTH, COLOR_ID);
  }
  let pose: string | null = null;
  if (flags & POSE_FLAG) {
    pose = reader.ascii(reader.bounded(MAX_POSE_LENGTH, 1));
    if (!isPoseId(pose)) throw new MalformedLink("pose");
  }
  return { ids, colors, pose, full: (flags & FULL_FLAG) !== 0 };
}

export function packLook(look: PackedLook): string | null {
  const ids = canonicalIds(look.ids);
  if (!ids) return null;
  const colors: LookColors = {};
  for (const key of LOOK_COLORS) {
    const value = look.colors[key];
    if (value === undefined || value === "") continue;
    if (!COLOR_ID.test(value)) return null;
    colors[key] = value;
  }
  const pose = isPoseId(look.pose) ? look.pose : null;
  return sealLink(LOOK_LINK_VERSION, (writer) => writeLook(writer, { ids, colors, pose, full: look.full }, ids));
}

export function unpackLook(text: string | null | undefined): PackedLook | null {
  return openLink(text, LOOK_LINK_VERSION, readLookBytes);
}

export function lookSearch(
  manifest: CharacterManifest,
  ids: readonly number[],
  colors: LookColors = {},
  options: StudioLinkOptions = {},
): string {
  const worn = idsFromPicks(manifest, picksFromIds(manifest, ids));
  const pose = isPoseId(options.pose) ? options.pose : null;
  const full = options.full ?? false;
  const hasColor = LOOK_COLORS.some((key) => Boolean(colors[key]));
  if (worn.length === 0 && !hasColor && pose === null && !full) return "";
  const packed = packLook({ ids: worn, colors, pose, full });
  if (packed === null) return studioSearch(worn, colors, options);
  return `?${new URLSearchParams({ [LOOK_PARAM]: packed }).toString()}`;
}

export function lookHref(
  manifest: CharacterManifest,
  ids: readonly number[],
  colors: LookColors = {},
  options: StudioLinkOptions = {},
): string {
  return `${STUDIO_PATH}${lookSearch(manifest, ids, colors, options)}`;
}

export interface StudioParams {
  ids: number[];
  colors: LookColors;
  pose: string | null;
  full: boolean;
  present: boolean;
}

function withPresence(look: PackedLook): StudioParams {
  return {
    ...look,
    present: look.ids.length > 0 || Object.keys(look.colors).length > 0 || look.full,
  };
}

const NO_LINK: StudioParams = { ids: [], colors: {}, pose: null, full: false, present: false };

export function isPackedStudioLink(search: string): boolean {
  return new URLSearchParams(search).has(LOOK_PARAM);
}

export function decodeStudioParams(search: string): StudioParams {
  const params = new URLSearchParams(search);
  if (params.has(LOOK_PARAM)) {
    const look = unpackLook(params.get(LOOK_PARAM));
    return look ? withPresence(look) : NO_LINK;
  }
  const ids = decodeWear(params.get(WEAR_PARAM));
  const colors = decodeColors(search);
  const pose = params.get(POSE_PARAM);
  return withPresence({ ids, colors, pose: isPoseId(pose) ? pose : null, full: params.get(FULL_PARAM) === "1" });
}

function swatchesFor(manifest: CharacterManifest, key: LookColor): CharacterSkin[] {
  return key === "skin" ? manifest.skins : key === "hair_color" ? manifest.hairColors : manifest.eyeColors;
}

function packedLinkIsExact(manifest: CharacterManifest, search: string): boolean {
  const look = unpackLook(new URLSearchParams(search).get(LOOK_PARAM));
  if (!look) return false;
  if (look.ids.some((id) => !publicPiece(manifest, id))) return false;
  if (idsFromPicks(manifest, picksFromIds(manifest, look.ids)).length !== look.ids.length) return false;
  return LOOK_COLORS.every((key) => {
    const value = look.colors[key];
    return value === undefined || value === OWN_COLOR || swatchesFor(manifest, key).some((swatch) => swatch.id === value);
  });
}

export function linkHasUnknownParts(manifest: CharacterManifest, search: string): boolean {
  if (isPackedStudioLink(search)) return !packedLinkIsExact(manifest, search);
  const params = new URLSearchParams(search);
  const wearText = params.get(WEAR_PARAM);
  if (wearText !== null) {
    const ids = decodeWear(wearText);
    if (ids.length === 0 && wearText.trim() !== "") return true;
    if (ids.some((id) => !publicPiece(manifest, id))) return true;
  }
  for (const key of LOOK_COLORS) {
    const value = params.get(COLOR_PARAMS[key]);
    if (value === null || value === OWN_COLOR) continue;
    if (!swatchesFor(manifest, key).some((swatch) => swatch.id === value)) return true;
  }
  const pose = params.get(POSE_PARAM);
  return pose !== null && !isPoseId(pose);
}

export function studioLinkParams(manifest: CharacterManifest, search: string): StudioParams {
  if (isPackedStudioLink(search)) {
    return packedLinkIsExact(manifest, search) ? decodeStudioParams(search) : NO_LINK;
  }
  const params = decodeStudioParams(search);
  const ids = params.ids.filter((id) => publicPiece(manifest, id) !== null);
  return { ...params, ids, present: ids.length > 0 || Object.keys(params.colors).length > 0 || params.full };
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
  return lookSearch(manifest, idsFromPicks(manifest, look.pieces), fullColors(manifest, look), {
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
