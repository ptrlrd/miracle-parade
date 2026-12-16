import { tint } from "@/lib/share-card/passport-palette";

export const PHOTO_RATIO = { width: 5, height: 7 } as const;
export const PHOTO_SIZE = { width: 720, height: 1008 } as const;
export const PHOTO_QUALITY = 0.9;

export function backdropGradient(context: CanvasRenderingContext2D, width: number, height: number): void {
  const sky = context.createLinearGradient(0, 0, 0, height);
  sky.addColorStop(0, tint("backdrop-sky"));
  sky.addColorStop(0.46, tint("backdrop-mid"));
  sky.addColorStop(1, tint("backdrop-ground"));
  context.fillStyle = sky;
  context.fillRect(0, 0, width, height);
  const glow = context.createRadialGradient(width * 0.5, height * 0.5, 0, width * 0.5, height * 0.5, height * 0.55);
  glow.addColorStop(0, tint("blob-gold"));
  glow.addColorStop(1, tint("blob-gold-clear"));
  context.fillStyle = glow;
  context.fillRect(0, 0, width, height);
}

export const BACKDROP_CSS = `radial-gradient(circle at 50% 50%, ${tint("blob-gold")} 0%, ${tint("blob-gold-clear")} 55%), linear-gradient(180deg, ${tint("backdrop-sky")} 0%, ${tint("backdrop-mid")} 46%, ${tint("backdrop-ground")} 100%)`;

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

export async function composePhoto(figure: string): Promise<Blob> {
  const { width, height } = PHOTO_SIZE;
  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  const context = canvas.getContext("2d");
  if (!context) throw new Error("canvas");
  backdropGradient(context, width, height);
  context.drawImage(await load(figure), 0, 0, width, height);
  return encode(canvas);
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
