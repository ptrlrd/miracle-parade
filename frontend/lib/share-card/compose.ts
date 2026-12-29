import type sharpModule from "sharp";
import type { OverlayOptions } from "sharp";
import { isTrustedPictureUrl } from "./hosts";
import type { CardBackdrop, CardSubject, LinkCard } from "./link-card";
import { token } from "./palette";
import { SIDE_LIMB } from "./title-fit";
import { CARD_HEIGHT, CARD_WIDTH, type CardImageFormat } from "./url";

type Sharp = typeof sharpModule;

const FETCH_TIMEOUT_MS = 4000;
const MAX_BYTES = 4_000_000;
const MAX_PIXELS = 24_000_000;
const ACCEPTED = /^image\/(?:png|jpeg|webp)$/;
const ART_QUALITY = 94;
const CARD_QUALITY = 84;
const SHADOW = { blur: 14, drop: 16, strength: 0.38, reach: 44 };
const LIMB_LINE = 6;
const PICTURE_MIN_WIDTH = 900;
const PICTURE_MIN_RATIO = 1.3;
const PICTURE_MAX_RATIO = 3;
const CLEAR = { r: 0, g: 0, b: 0, alpha: 0 };

export class MissingArt extends Error {}

export async function loadSharp(): Promise<Sharp> {
  return (await import("sharp")).default;
}

type Fetched = Buffer | "missing" | "unreachable";

async function fetchPicture(url: string): Promise<Fetched> {
  if (!isTrustedPictureUrl(url)) return "missing";
  try {
    const response = await fetch(url, { signal: AbortSignal.timeout(FETCH_TIMEOUT_MS), cache: "no-store" });
    if (!response.ok) return response.status === 404 || response.status === 410 ? "missing" : "unreachable";
    const type = (response.headers.get("content-type") ?? "").split(";")[0].trim();
    if (!ACCEPTED.test(type)) return "missing";
    const bytes = Buffer.from(await response.arrayBuffer());
    return bytes.byteLength > MAX_BYTES ? "missing" : bytes;
  } catch {
    return "unreachable";
  }
}

const STARS: readonly [x: number, y: number, r: number][] = [
  [60, 70, 3], [150, 40, 2], [262, 92, 2], [420, 120, 2], [96, 128, 2], [212, 150, 3], [388, 196, 2],
  [470, 250, 3], [38, 205, 2], [440, 430, 2], [300, 470, 3], [180, 455, 2], [478, 360, 2],
];
const BRIGHT_STAR = [330, 46, 4] as const;

export function sidePanelSvg(): string {
  const { x, y, radius } = SIDE_LIMB;
  const stars = STARS.map(([cx, cy, r]) => `<circle cx="${cx}" cy="${cy}" r="${r}" fill="${token("ground-ink")}"/>`);
  const [cx, cy, r] = BRIGHT_STAR;
  return [
    `<svg xmlns="http://www.w3.org/2000/svg" width="${CARD_WIDTH}" height="${CARD_HEIGHT}">`,
    `<defs><radialGradient id="night" cx="60%" cy="40%" r="70%">`,
    `<stop offset="0" stop-color="${token("ground-mid")}"/><stop offset="1" stop-color="${token("ground")}"/>`,
    `</radialGradient></defs>`,
    `<circle cx="${x}" cy="${y}" r="${radius + LIMB_LINE}" fill="${token("highlight")}"/>`,
    `<circle cx="${x}" cy="${y}" r="${radius}" fill="url(#night)"/>`,
    `<g opacity="0.7">${stars.join("")}<circle cx="${cx}" cy="${cy}" r="${r}" fill="${token("ground-star")}"/></g>`,
    `</svg>`,
  ].join("");
}

function fitsScene(width: number, height: number): boolean {
  const ratio = width / height;
  return width >= PICTURE_MIN_WIDTH && ratio >= PICTURE_MIN_RATIO && ratio <= PICTURE_MAX_RATIO;
}

interface Drawn<T> {
  drawn: T | null;
  whole: boolean;
}

async function drawBackdrop(sharp: Sharp, { sources, focus, picky }: CardBackdrop): Promise<Drawn<Buffer>> {
  let whole = true;
  for (const [at, url] of sources.entries()) {
    const bytes = await fetchPicture(url);
    if (typeof bytes === "string") {
      if (bytes === "unreachable") whole = false;
      continue;
    }
    const { width, height } = await sharp(bytes, { limitInputPixels: MAX_PIXELS }).metadata();
    if (picky && at < sources.length - 1 && !fitsScene(width, height)) continue;
    const scale = Math.max(CARD_WIDTH / width, CARD_HEIGHT / height);
    const covered = {
      width: Math.max(CARD_WIDTH, Math.round(width * scale)),
      height: Math.max(CARD_HEIGHT, Math.round(height * scale)),
    };
    const drawn = await sharp(bytes, { limitInputPixels: MAX_PIXELS })
      .flatten({ background: token("ground") })
      .resize(covered.width, covered.height, { fit: "fill" })
      .extract({
        left: Math.round((covered.width - CARD_WIDTH) / 2),
        top: Math.round((covered.height - CARD_HEIGHT) * focus),
        width: CARD_WIDTH,
        height: CARD_HEIGHT,
      })
      .png({ compressionLevel: 1 })
      .toBuffer();
    return { drawn, whole };
  }
  return { drawn: null, whole };
}

interface Layer {
  input: Buffer;
  width: number;
  height: number;
  left: number;
  top: number;
}

async function clipped(sharp: Sharp, layer: Layer): Promise<OverlayOptions[]> {
  const left = Math.max(0, -layer.left);
  const top = Math.max(0, -layer.top);
  const width = Math.min(layer.width, CARD_WIDTH - layer.left) - left;
  const height = Math.min(layer.height, CARD_HEIGHT - layer.top) - top;
  if (width <= 0 || height <= 0) return [];
  const input = await sharp(layer.input).extract({ left, top, width, height }).png({ compressionLevel: 1 }).toBuffer();
  return [{ input, left: layer.left + left, top: layer.top + top }];
}

async function shadowOf(sharp: Sharp, picture: Buffer): Promise<{ input: Buffer; width: number; height: number }> {
  const { data, info } = await sharp(picture)
    .extend({ top: SHADOW.reach, bottom: SHADOW.reach, left: SHADOW.reach, right: SHADOW.reach, background: CLEAR })
    .extractChannel("alpha")
    .blur(SHADOW.blur)
    .linear(SHADOW.strength, 0)
    .raw()
    .toBuffer({ resolveWithObject: true });
  const input = await sharp({
    create: { width: info.width, height: info.height, channels: 3, background: token("ground") },
  })
    .joinChannel(data, { raw: { width: info.width, height: info.height, channels: 1 } })
    .png({ compressionLevel: 1 })
    .toBuffer();
  return { input, width: info.width, height: info.height };
}

async function trimmed(sharp: Sharp, bytes: Buffer): Promise<Buffer> {
  const picture = await sharp(bytes, { limitInputPixels: MAX_PIXELS }).ensureAlpha().png({ compressionLevel: 1 }).toBuffer();
  return sharp(picture)
    .trim({ background: CLEAR, threshold: 8 })
    .png({ compressionLevel: 1 })
    .toBuffer()
    .catch(() => picture);
}

async function drawSubject(sharp: Sharp, subject: CardSubject): Promise<Drawn<OverlayOptions[]>> {
  let whole = true;
  for (const url of subject.sources) {
    const bytes = await fetchPicture(url);
    if (typeof bytes === "string") {
      if (bytes === "unreachable") whole = false;
      continue;
    }
    const { data: input, info } = await sharp(await trimmed(sharp, bytes))
      .resize(subject.width, subject.height, { fit: "inside" })
      .png({ compressionLevel: 1 })
      .toBuffer({ resolveWithObject: true });
    const left = Math.round(subject.x - info.width / 2);
    const top = Math.round(subject.placing === "standing" ? subject.y : subject.y - info.height / 2);
    const shadow = await shadowOf(sharp, input);
    const drawn = [
      ...(await clipped(sharp, { ...shadow, left: left - SHADOW.reach, top: top - SHADOW.reach + SHADOW.drop })),
      ...(await clipped(sharp, { input, width: info.width, height: info.height, left, top })),
    ];
    return { drawn, whole };
  }
  return { drawn: null, whole };
}

export interface CardArt {
  picture: Buffer;
  whole: boolean;
}

export async function composeArt(card: LinkCard): Promise<CardArt> {
  const sharp = await loadSharp();
  const [backdrop, subjects] = await Promise.all([
    drawBackdrop(sharp, card.backdrop),
    Promise.all(card.subjects.map((subject) => drawSubject(sharp, subject))),
  ]);
  if (!backdrop.drawn) throw new MissingArt("No backdrop loaded");
  if (subjects.length > 0 && subjects.every(({ drawn }) => !drawn)) throw new MissingArt("No subject loaded");
  const panel = card.layout === "side" ? [{ input: Buffer.from(sidePanelSvg()), left: 0, top: 0 }] : [];
  const picture = await sharp(backdrop.drawn)
    .composite([...panel, ...subjects.flatMap(({ drawn }) => drawn ?? [])])
    .removeAlpha()
    .jpeg({ quality: ART_QUALITY, chromaSubsampling: "4:4:4" })
    .toBuffer();
  return { picture, whole: backdrop.whole && subjects.every(({ whole }) => whole) };
}

export async function finishCard(art: Buffer, overlay: ArrayBuffer, format: CardImageFormat): Promise<Uint8Array<ArrayBuffer>> {
  const sharp = await loadSharp();
  const card = sharp(art).composite([{ input: Buffer.from(overlay), left: 0, top: 0 }]).removeAlpha();
  const bytes = await (format === "png" ? card.png() : card.jpeg({ quality: CARD_QUALITY, mozjpeg: true })).toBuffer();
  return new Uint8Array(bytes);
}

export async function asJpeg(png: ArrayBuffer): Promise<Uint8Array<ArrayBuffer>> {
  const sharp = await loadSharp();
  return new Uint8Array(await sharp(Buffer.from(png)).jpeg({ quality: CARD_QUALITY, mozjpeg: true }).toBuffer());
}
