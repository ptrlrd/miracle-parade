import { DEFAULT_BACKGROUND, paintBackground, type PhotoBackgroundId } from "@/lib/passport-backgrounds";
import type { MarketCardFormat } from "@/lib/share-card/market";

export interface PortraitRect {
  x: number;
  y: number;
  width: number;
  height: number;
  radius: number;
}

export const FIGURE_SIZE = { width: 720, height: 1008 } as const;

export function portraitRect(format: MarketCardFormat, hobbies: boolean): PortraitRect {
  if (format === "tall") return { x: 57, y: 191, width: 324, height: 456, radius: 28 };
  return { x: 49, y: 139, width: 308, height: hobbies ? 414 : 434, radius: 20 };
}

function load(source: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const image = new Image();
    image.onload = () => resolve(image);
    image.onerror = () => reject(new Error("picture"));
    image.src = source;
  });
}

function roundedPath(context: CanvasRenderingContext2D, rect: PortraitRect): void {
  const { x, y, width, height, radius } = rect;
  context.beginPath();
  context.moveTo(x + radius, y);
  context.arcTo(x + width, y, x + width, y + height, radius);
  context.arcTo(x + width, y + height, x, y + height, radius);
  context.arcTo(x, y + height, x, y, radius);
  context.arcTo(x, y, x + width, y, radius);
  context.closePath();
}

export async function composeVisitorCard(
  card: Blob,
  figure: string,
  format: MarketCardFormat,
  hobbies: boolean,
  background: PhotoBackgroundId = DEFAULT_BACKGROUND,
): Promise<Blob> {
  const cardUrl = URL.createObjectURL(card);
  try {
    const [base, character] = await Promise.all([load(cardUrl), load(figure)]);
    const canvas = document.createElement("canvas");
    canvas.width = base.naturalWidth;
    canvas.height = base.naturalHeight;
    const context = canvas.getContext("2d");
    if (!context) throw new Error("canvas");
    context.drawImage(base, 0, 0);
    const rect = portraitRect(format, hobbies);
    context.save();
    roundedPath(context, rect);
    context.clip();
    context.translate(rect.x, rect.y);
    paintBackground(background, context, rect.width, rect.height);
    context.drawImage(character, 0, 0, rect.width, rect.height);
    context.restore();
    return await new Promise<Blob>((resolve, reject) => {
      canvas.toBlob((png) => (png ? resolve(png) : reject(new Error("encode"))), "image/png");
    });
  } finally {
    URL.revokeObjectURL(cardUrl);
  }
}
