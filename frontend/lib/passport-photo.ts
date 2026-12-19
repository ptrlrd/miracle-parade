import { paintBackground, type PhotoBackgroundId } from "@/lib/passport-backgrounds";

export const PHOTO_RATIO = { width: 5, height: 7 } as const;
export const PHOTO_SIZE = { width: 720, height: 1008 } as const;
export const PHOTO_QUALITY = 0.9;

function load(source: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const image = new Image();
    image.onload = () => resolve(image);
    image.onerror = () => reject(new Error("picture"));
    image.src = source;
  });
}

function encode(canvas: HTMLCanvasElement): Promise<Blob> {
  return new Promise((resolve, reject) => {
    canvas.toBlob(
      (webp) => {
        if (webp && webp.type === "image/webp") {
          resolve(webp);
          return;
        }
        canvas.toBlob((jpeg) => (jpeg ? resolve(jpeg) : reject(new Error("encode"))), "image/jpeg", PHOTO_QUALITY);
      },
      "image/webp",
      PHOTO_QUALITY,
    );
  });
}

export async function composePhoto(figure: string, background: PhotoBackgroundId): Promise<Blob> {
  const { width, height } = PHOTO_SIZE;
  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  const context = canvas.getContext("2d");
  if (!context) throw new Error("canvas");
  paintBackground(background, context, width, height);
  context.drawImage(await load(figure), 0, 0, width, height);
  return encode(canvas);
}

export const FIGURE_SAMPLE = { width: 36, height: 50 } as const;
export const FIGURE_MIN_COVER = 0.04;
export const PHOTO_CHANGED_EVENT = "mp-passport-photo-change";

export async function hasFigure(figure: string): Promise<boolean> {
  const { width, height } = FIGURE_SAMPLE;
  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  const context = canvas.getContext("2d", { willReadFrequently: true });
  if (!context) return false;
  context.drawImage(await load(figure), 0, 0, width, height);
  const { data } = context.getImageData(0, 0, width, height);
  let covered = 0;
  for (let at = 3; at < data.length; at += 4) if (data[at] > 16) covered += 1;
  return covered / (width * height) >= FIGURE_MIN_COVER;
}

export function announcePhotoChange(): void {
  window.dispatchEvent(new Event(PHOTO_CHANGED_EVENT));
}

export function blobBase64(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result).split(",", 2)[1] ?? "");
    reader.onerror = () => reject(new Error("read"));
    reader.readAsDataURL(blob);
  });
}

export function hasCharacter(look: { pieces: Record<string, number> } | null): boolean {
  return look !== null && (Object.keys(look.pieces).length > 0 || Object.keys(look).length > 1);
}
