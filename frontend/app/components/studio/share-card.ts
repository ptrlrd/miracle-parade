import { ASSETS_URL } from "@/lib/site";
import { WARDROBE, placePicture } from "@/lib/studio-backgrounds";
import { CARD_HEIGHT, CARD_WIDTH, cardLayout, fitLines, type Rect } from "@/lib/share-card-layout";
import type { ShownPicture } from "./stage-background";

export interface CardPiece {
  name: string;
  icon: string | null;
}

export interface CardInput {
  snapshot: string | null;
  title: string;
  countLabel: string;
  pieces: CardPiece[];
  wordmark: string;
  backdrop: HTMLElement | null;
  picture: ShownPicture | null;
}

interface Palette {
  sheet: string;
  dot: string;
  ink: string;
  muted: string;
  panel: string;
  edge: string;
  paper: string;
  action: string;
  actionInk: string;
  inner: string;
  outer: string;
  floor: string;
  flat: boolean;
  display: string;
  text: string;
}

const RADIUS = 30;

export function cardIconSource(icon: string | undefined | null): string | null {
  if (!icon) return null;
  const prefix = `${ASSETS_URL}/`;
  if (icon.startsWith(prefix)) {
    const file = icon.slice(prefix.length);
    return /^[\w.-]+$/.test(file) ? `/card-icons/${file}` : null;
  }
  return icon.startsWith("/") && !icon.startsWith("//") ? icon : null;
}

function resolveColor(host: HTMLElement, value: string, fallback: string): string {
  const probe = document.createElement("span");
  probe.style.color = value;
  probe.style.display = "none";
  host.appendChild(probe);
  const color = getComputedStyle(probe).color;
  probe.remove();
  return color || fallback;
}

function readPalette(backdrop: HTMLElement | null): Palette {
  const root = document.documentElement;
  const host = backdrop ?? document.body;
  const read = (name: string, on: HTMLElement = root) => resolveColor(on, `var(${name})`, "gray");
  const probe = document.createElement("span");
  probe.className = "font-display";
  probe.style.display = "none";
  document.body.appendChild(probe);
  const display = getComputedStyle(probe).fontFamily;
  probe.remove();
  return {
    sheet: read("--sheet"),
    dot: read("--sheet-dot"),
    ink: read("--sheet-ink"),
    muted: read("--sheet-muted"),
    panel: read("--panel"),
    edge: read("--panel-edge"),
    paper: read("--paper"),
    action: read("--action-deep"),
    actionInk: read("--action-deep-ink"),
    inner: read("--studio-inner", host),
    outer: read("--studio-outer", host),
    floor: read("--studio-floor", host),
    flat: host.dataset.backdrop === WARDROBE,
    display: display || "sans-serif",
    text: getComputedStyle(document.body).fontFamily || "sans-serif",
  };
}

function loadImage(src: string, crossOrigin: boolean): Promise<HTMLImageElement | null> {
  return new Promise((done) => {
    const image = new Image();
    if (crossOrigin) image.crossOrigin = "anonymous";
    image.decoding = "async";
    image.onload = () => done(image);
    image.onerror = () => done(null);
    image.src = src;
  });
}

function contain(image: HTMLImageElement, box: Rect): Rect {
  const scale = Math.min(box.width / image.naturalWidth, box.height / image.naturalHeight);
  const width = image.naturalWidth * scale;
  const height = image.naturalHeight * scale;
  return { x: box.x + (box.width - width) / 2, y: box.y + (box.height - height) / 2, width, height };
}

function toBlob(canvas: HTMLCanvasElement): Promise<Blob> {
  return new Promise((done, fail) => {
    try {
      canvas.toBlob((blob) => (blob ? done(blob) : fail(new Error("No image"))), "image/png");
    } catch (error) {
      fail(error);
    }
  });
}

function leaf(context: CanvasRenderingContext2D, x: number, y: number, size: number): void {
  const big = size * 0.36;
  const small = size * 0.1;
  context.beginPath();
  context.roundRect(x, y, size, size, [big, big, big, small]);
  context.fill();
}

function paintPicture(context: CanvasRenderingContext2D, { picture, image }: ShownPicture, stage: Rect): void {
  const placed = placePicture(picture, { width: image.naturalWidth, height: image.naturalHeight }, stage);
  for (const spot of placed.spots) {
    context.drawImage(image, stage.x + spot.x, stage.y + spot.y, placed.width, placed.height);
  }
}

async function draw(input: CardInput, palette: Palette, icons: (HTMLImageElement | null)[] | null) {
  const canvas = document.createElement("canvas");
  canvas.width = CARD_WIDTH;
  canvas.height = CARD_HEIGHT;
  const context = canvas.getContext("2d");
  if (!context) throw new Error("No canvas");
  const layout = cardLayout(icons ? input.pieces.length : 0);

  context.fillStyle = palette.sheet;
  context.fillRect(0, 0, CARD_WIDTH, CARD_HEIGHT);
  context.fillStyle = palette.dot;
  for (let y = 8; y < CARD_HEIGHT; y += 16) {
    for (let x = 8; x < CARD_WIDTH; x += 16) {
      context.beginPath();
      context.arc(x, y, 1.3, 0, Math.PI * 2);
      context.fill();
    }
  }

  const stage = { x: 24, y: 24, width: layout.render.width - 24, height: CARD_HEIGHT - 48 };
  context.save();
  context.beginPath();
  context.roundRect(stage.x, stage.y, stage.width, stage.height, RADIUS);
  context.clip();
  const glow = palette.flat
    ? context.createLinearGradient(0, stage.y + stage.height, 0, stage.y)
    : context.createRadialGradient(
        stage.x + stage.width / 2,
        stage.y + stage.height * 0.4,
        0,
        stage.x + stage.width / 2,
        stage.y + stage.height * 0.4,
        stage.height * 0.75,
      );
  glow.addColorStop(0, palette.inner);
  glow.addColorStop(1, palette.outer);
  context.fillStyle = glow;
  context.fillRect(stage.x, stage.y, stage.width, stage.height);
  context.fillStyle = palette.floor;
  context.beginPath();
  context.ellipse(
    stage.x + stage.width / 2,
    stage.y + stage.height * 0.92,
    stage.width * 0.36,
    stage.height * 0.06,
    0,
    0,
    Math.PI * 2,
  );
  context.fill();
  if (input.picture) paintPicture(context, input.picture, stage);
  if (input.snapshot) {
    const picture = await loadImage(input.snapshot, false);
    if (picture) {
      const box = contain(picture, stage);
      context.drawImage(picture, box.x, box.y, box.width, box.height);
    }
  }
  context.restore();
  context.lineWidth = 6;
  context.strokeStyle = palette.paper;
  context.beginPath();
  context.roundRect(stage.x, stage.y, stage.width, stage.height, RADIUS);
  context.stroke();

  context.fillStyle = palette.ink;
  context.textBaseline = "alphabetic";
  context.font = `800 ${layout.title.size}px ${palette.display}`;
  const lines = fitLines(
    input.title,
    (text) => context.measureText(text).width,
    layout.title.maxWidth,
    layout.title.maxLines,
  );
  lines.forEach((line, at) => context.fillText(line, layout.title.x, layout.title.y + at * layout.title.lineHeight));

  const shift = (lines.length - 1) * layout.title.lineHeight - layout.title.lineHeight;
  const badgeY = layout.badge.y + shift;
  context.font = `800 27px ${palette.display}`;
  if (input.countLabel) {
    const badgeWidth = context.measureText(input.countLabel).width + 40;
    context.fillStyle = palette.action;
    context.beginPath();
    context.roundRect(layout.badge.x, badgeY, badgeWidth, layout.badge.height, layout.badge.height / 2);
    context.fill();
    context.fillStyle = palette.actionInk;
    context.textBaseline = "middle";
    context.fillText(input.countLabel, layout.badge.x + 20, badgeY + layout.badge.height / 2 + 1);
  }

  const gridShift = shift;
  if (icons) {
    layout.grid.cells.forEach((cell, at) => {
      const y = cell.y + gridShift;
      context.fillStyle = palette.edge;
      context.beginPath();
      context.roundRect(cell.x, y, cell.width, cell.height, 18);
      context.fill();
      context.fillStyle = palette.panel;
      context.beginPath();
      context.roundRect(cell.x, y, cell.width, cell.height - 5, 18);
      context.fill();
      const last = at === layout.grid.cells.length - 1 && layout.grid.overflow > 0;
      const image = icons[at];
      if (last) {
        context.fillStyle = palette.ink;
        context.font = `800 ${Math.round(cell.width * 0.3)}px ${palette.display}`;
        context.textAlign = "center";
        context.fillText(`+${layout.grid.overflow + 1}`, cell.x + cell.width / 2, y + cell.height / 2);
        context.textAlign = "start";
      } else if (image) {
        const inset = cell.width * 0.1;
        const box = contain(image, {
          x: cell.x + inset,
          y: y + inset,
          width: cell.width - inset * 2,
          height: cell.height - inset * 2 - 5,
        });
        context.drawImage(image, box.x, box.y, box.width, box.height);
      }
    });
  } else {
    context.fillStyle = palette.ink;
    context.textBaseline = "alphabetic";
    context.font = `700 26px ${palette.text}`;
    const top = badgeY + layout.badge.height + 52;
    const room = Math.max(1, Math.floor((CARD_HEIGHT - 110 - top) / 36));
    const shown = input.pieces.slice(0, input.pieces.length > room ? room - 1 : room);
    shown.forEach((piece, at) => {
      const [line] = fitLines(`• ${piece.name}`, (text) => context.measureText(text).width, layout.text.width, 1);
      context.fillText(line ?? "", layout.text.x, top + at * 36);
    });
    if (input.pieces.length > shown.length) {
      context.fillStyle = palette.muted;
      context.fillText(`+${input.pieces.length - shown.length}`, layout.text.x, top + shown.length * 36);
    }
  }

  context.textBaseline = "alphabetic";
  context.font = `800 28px ${palette.display}`;
  const markWidth = context.measureText(input.wordmark).width;
  context.fillStyle = palette.action;
  leaf(context, layout.wordmark.x - markWidth - 34, layout.wordmark.y - 22, 24);
  context.fillStyle = palette.ink;
  context.textAlign = "right";
  context.fillText(input.wordmark, layout.wordmark.x, layout.wordmark.y);
  context.textAlign = "start";
  return toBlob(canvas);
}

export async function drawShareCard(input: CardInput): Promise<Blob> {
  const palette = readPalette(input.backdrop);
  await Promise.all([
    document.fonts.load(`800 54px ${palette.display}`, input.title).catch(() => null),
    document.fonts.load(`700 26px ${palette.text}`).catch(() => null),
  ]);
  const sources = input.pieces.map((piece) => cardIconSource(piece.icon));
  const icons = sources.every((source) => source)
    ? await Promise.all(sources.map((source) => loadImage(source!, true)))
    : null;
  const usable = icons && icons.every((icon) => icon) ? icons : null;
  try {
    return await draw(input, palette, usable);
  } catch {
    return draw(input, palette, null);
  }
}
