import { cardIconSource } from "@/app/components/studio/share-card";
import {
  LEVEL_CARD_GAP,
  LEVEL_CARD_PAD,
  LEVEL_CARD_WIDTH,
  MAX_PART_LINES,
  PART_LINE,
  flowChips,
  levelCardLayout,
  type CellRect,
} from "@/lib/level-card-layout";
import { fitLines } from "@/lib/share-card-layout";

export interface SharePart {
  name: string;
  icon: string | null;
}

export interface ShareDish {
  name: string;
  icon: string | null;
  facts: string;
  parts: SharePart[];
}

export interface LevelCardInput {
  number: string | null;
  heading: string;
  subtitle: string;
  countLabel: string;
  note: string;
  dishes: ShareDish[];
  footer: string;
  wordmark: string;
}

interface Palette {
  sheet: string;
  dot: string;
  ink: string;
  muted: string;
  panel: string;
  edge: string;
  paper: string;
  chip: string;
  line: string;
  bright: string;
  tile: string;
  action: string;
  display: string;
  text: string;
}

const ICON_SIZE = 88;
const ICON_GAP = 22;
const CELL_INSET = 16;
const CHIP_HEIGHT = 32;
const CHIP_ICON = 26;
const CHIP_GAP = 8;
const CHIP_FONT = 19;
const NUMBER_TILE = 156;
const CELL_BASE_TOP = 118;
const NAME_SIZES = [29, 26, 23];

function readColor(name: string): string {
  const probe = document.createElement("span");
  probe.style.color = `var(${name})`;
  probe.style.display = "none";
  document.body.appendChild(probe);
  const color = getComputedStyle(probe).color;
  probe.remove();
  return color || "gray";
}

function fontOf(className: string): string {
  const probe = document.createElement("span");
  probe.className = className;
  probe.style.display = "none";
  document.body.appendChild(probe);
  const family = getComputedStyle(probe).fontFamily;
  probe.remove();
  return family || "sans-serif";
}

function readPalette(): Palette {
  return {
    sheet: readColor("--sheet"),
    dot: readColor("--sheet-dot"),
    ink: readColor("--sheet-ink"),
    muted: readColor("--sheet-muted"),
    panel: readColor("--panel"),
    edge: readColor("--panel-edge"),
    paper: readColor("--paper"),
    chip: readColor("--chip"),
    line: readColor("--line"),
    bright: readColor("--recipes-bright"),
    tile: readColor("--tile-yellow"),
    action: readColor("--action-deep"),
    display: fontOf("font-display"),
    text: fontOf("font-sans"),
  };
}

function loadImage(src: string): Promise<HTMLImageElement | null> {
  return new Promise((done) => {
    const image = new Image();
    image.crossOrigin = "anonymous";
    image.decoding = "async";
    image.onload = () => done(image);
    image.onerror = () => done(null);
    image.src = src;
  });
}

function drawContained(context: CanvasRenderingContext2D, image: HTMLImageElement, x: number, y: number, size: number) {
  const scale = Math.min(size / image.naturalWidth, size / image.naturalHeight);
  const width = image.naturalWidth * scale;
  const height = image.naturalHeight * scale;
  context.drawImage(image, x + (size - width) / 2, y + (size - height) / 2, width, height);
}

function roundRect(context: CanvasRenderingContext2D, x: number, y: number, width: number, height: number, radius: number | number[]) {
  context.beginPath();
  context.roundRect(x, y, width, height, radius);
  context.fill();
}

function oneLine(context: CanvasRenderingContext2D, text: string, room: number): string {
  return fitLines(text, (value) => context.measureText(value).width, room, 1)[0] ?? "";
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

async function loadIcons(sources: (string | null)[]): Promise<Map<string, HTMLImageElement>> {
  const unique = [...new Set(sources.filter((source): source is string => Boolean(source)))];
  const loaded = await Promise.all(unique.map(async (source) => [source, await loadImage(source)] as const));
  return new Map(loaded.filter((entry): entry is readonly [string, HTMLImageElement] => entry[1] !== null));
}

async function draw(input: LevelCardInput, palette: Palette, icons: Map<string, HTMLImageElement>) {
  const measureCanvas = document.createElement("canvas").getContext("2d");
  if (!measureCanvas) throw new Error("No canvas");
  measureCanvas.font = `700 ${CHIP_FONT}px ${palette.text}`;
  const chipRoom = (LEVEL_CARD_WIDTH - LEVEL_CARD_PAD * 2 - LEVEL_CARD_GAP) / 2 - CELL_INSET * 2;
  const chipWidth = (part: SharePart) =>
    Math.ceil(measureCanvas.measureText(part.name).width) + 2 + (part.icon && icons.has(part.icon) ? CHIP_ICON + 24 : 28);
  const moreWidth = (hidden: number) => Math.ceil(measureCanvas.measureText(`+${hidden}`).width) + 24;
  const flows = input.dishes.map((dish) =>
    flowChips(dish.parts.map(chipWidth), chipRoom, CHIP_GAP, MAX_PART_LINES, moreWidth),
  );
  const layout = levelCardLayout(flows.map((flow) => flow.lines));

  const canvas = document.createElement("canvas");
  canvas.width = layout.width;
  canvas.height = layout.height;
  const context = canvas.getContext("2d");
  if (!context) throw new Error("No canvas");

  context.fillStyle = palette.sheet;
  context.fillRect(0, 0, layout.width, layout.height);
  context.fillStyle = palette.dot;
  for (let y = 8; y < layout.height; y += 16) {
    for (let x = 8; x < layout.width; x += 16) {
      context.beginPath();
      context.arc(x, y, 1.3, 0, Math.PI * 2);
      context.fill();
    }
  }

  const top = LEVEL_CARD_PAD;
  const left = LEVEL_CARD_PAD;
  context.fillStyle = palette.edge;
  roundRect(context, left, top + 8, NUMBER_TILE, NUMBER_TILE, 34);
  context.fillStyle = palette.bright;
  roundRect(context, left, top, NUMBER_TILE, NUMBER_TILE, 34);
  context.fillStyle = palette.ink;
  context.textAlign = "center";
  context.textBaseline = "middle";
  if (input.number) {
    const size = input.number.length > 1 ? 104 : 124;
    context.font = `800 ${size}px ${palette.display}`;
    context.fillText(input.number, left + NUMBER_TILE / 2, top + NUMBER_TILE / 2 + size * 0.06);
  } else {
    context.fillStyle = palette.paper;
    const leafSize = 64;
    roundRect(context, left + (NUMBER_TILE - leafSize) / 2, top + (NUMBER_TILE - leafSize) / 2, leafSize, leafSize, [
      leafSize * 0.6,
      leafSize * 0.1,
      leafSize * 0.6,
      leafSize * 0.1,
    ]);
  }
  context.textAlign = "start";
  context.textBaseline = "alphabetic";

  const textLeft = left + NUMBER_TILE + 32;
  const textRoom = layout.width - LEVEL_CARD_PAD - textLeft;
  context.fillStyle = palette.ink;
  context.font = `800 62px ${palette.display}`;
  context.fillText(oneLine(context, input.heading, textRoom), textLeft, top + 64);
  let lineY = top + 106;
  if (input.subtitle) {
    context.fillStyle = palette.muted;
    context.font = `800 30px ${palette.display}`;
    context.fillText(oneLine(context, input.subtitle, textRoom), textLeft, lineY);
    lineY += 20;
  }
  context.font = `800 24px ${palette.display}`;
  const badgeWidth = context.measureText(input.countLabel).width + 36;
  context.fillStyle = palette.action;
  roundRect(context, textLeft, lineY, badgeWidth, 40, 20);
  context.fillStyle = palette.paper;
  context.textBaseline = "middle";
  context.fillText(input.countLabel, textLeft + 18, lineY + 21);
  if (input.note) {
    const noteLeft = textLeft + badgeWidth + 18;
    context.fillStyle = palette.muted;
    context.font = `700 22px ${palette.text}`;
    context.fillText(oneLine(context, input.note, layout.width - LEVEL_CARD_PAD - noteLeft), noteLeft, lineY + 21);
  }
  context.textBaseline = "alphabetic";

  input.dishes.forEach((dish, at) => drawDish(context, palette, icons, dish, layout.cells[at], flows[at]));

  const footY = layout.height - LEVEL_CARD_PAD + 6;
  context.fillStyle = palette.muted;
  context.font = `700 24px ${palette.text}`;
  context.fillText(oneLine(context, input.footer, layout.width / 2), left, footY);
  context.font = `800 28px ${palette.display}`;
  const markWidth = context.measureText(input.wordmark).width;
  const markRight = layout.width - LEVEL_CARD_PAD;
  context.fillStyle = palette.action;
  roundRect(context, markRight - markWidth - 34, footY - 22, 24, 24, [8.6, 2.4, 8.6, 2.4]);
  context.fillStyle = palette.ink;
  context.textAlign = "right";
  context.fillText(input.wordmark, markRight, footY);
  context.textAlign = "start";
  return toBlob(canvas);
}

function drawDish(
  context: CanvasRenderingContext2D,
  palette: Palette,
  icons: Map<string, HTMLImageElement>,
  dish: ShareDish,
  cell: CellRect,
  flow: ReturnType<typeof flowChips>,
) {
  context.fillStyle = palette.edge;
  roundRect(context, cell.x, cell.y, cell.width, cell.height, 22);
  context.fillStyle = palette.panel;
  roundRect(context, cell.x, cell.y, cell.width, cell.height - 5, 22);

  const iconX = cell.x + CELL_INSET;
  const iconY = cell.y + CELL_INSET;
  context.fillStyle = palette.paper;
  roundRect(context, iconX - 3, iconY - 3, ICON_SIZE + 6, ICON_SIZE + 6, 22);
  context.fillStyle = palette.tile;
  roundRect(context, iconX, iconY, ICON_SIZE, ICON_SIZE, 19);
  const picture = dish.icon ? icons.get(dish.icon) : undefined;
  if (picture) drawContained(context, picture, iconX + 8, iconY + 8, ICON_SIZE - 16);

  const textX = iconX + ICON_SIZE + ICON_GAP;
  const room = cell.x + cell.width - CELL_INSET - textX;
  context.fillStyle = palette.ink;
  const size = NAME_SIZES.find((each) => {
    context.font = `800 ${each}px ${palette.display}`;
    return context.measureText(dish.name).width <= room;
  });
  if (size) {
    context.fillText(dish.name, textX, cell.y + 50);
  } else {
    context.font = `800 ${NAME_SIZES[NAME_SIZES.length - 1]}px ${palette.display}`;
    fitLines(dish.name, (value) => context.measureText(value).width, room, 2).forEach((line, at) =>
      context.fillText(line, textX, cell.y + 42 + at * 26),
    );
  }
  context.fillStyle = palette.muted;
  context.font = `700 ${size ? 21 : 19}px ${palette.text}`;
  context.fillText(oneLine(context, dish.facts, room), textX, cell.y + (size ? 86 : 98));

  const chipTop = cell.y + CELL_BASE_TOP;
  context.font = `700 ${CHIP_FONT}px ${palette.text}`;
  context.textBaseline = "middle";
  for (const spot of flow.spots) {
    const part = dish.parts[spot.index];
    const x = cell.x + CELL_INSET + spot.x;
    const y = chipTop + spot.line * PART_LINE;
    context.fillStyle = palette.line;
    roundRect(context, x, y, spot.width, CHIP_HEIGHT, CHIP_HEIGHT / 2);
    context.fillStyle = palette.chip;
    roundRect(context, x + 2, y + 2, spot.width - 4, CHIP_HEIGHT - 4, CHIP_HEIGHT / 2 - 2);
    const image = part.icon ? icons.get(part.icon) : undefined;
    let labelX = x + 14;
    if (image) {
      drawContained(context, image, x + 5, y + (CHIP_HEIGHT - CHIP_ICON) / 2, CHIP_ICON);
      labelX = x + CHIP_ICON + 10;
    }
    context.fillStyle = palette.ink;
    context.fillText(oneLine(context, part.name, x + spot.width - 12 - labelX), labelX, y + CHIP_HEIGHT / 2 + 1);
  }
  if (flow.hidden > 0) {
    const last = flow.spots[flow.spots.length - 1];
    const x = cell.x + CELL_INSET + (last ? last.x + last.width + CHIP_GAP : 0);
    const y = chipTop + (last?.line ?? 0) * PART_LINE;
    context.fillStyle = palette.muted;
    context.fillText(`+${flow.hidden}`, x + 8, y + CHIP_HEIGHT / 2 + 1);
  }
  context.textBaseline = "alphabetic";
}


export async function drawLevelCard(input: LevelCardInput): Promise<Blob> {
  const palette = readPalette();
  await Promise.all([
    document.fonts.load(`800 62px ${palette.display}`, input.heading).catch(() => null),
    document.fonts.load(`700 21px ${palette.text}`).catch(() => null),
  ]);
  const sources = input.dishes.flatMap((dish) => [
    cardIconSource(dish.icon),
    ...dish.parts.map((part) => cardIconSource(part.icon)),
  ]);
  const icons = await loadIcons(sources);
  const local = (input: LevelCardInput): LevelCardInput => ({
    ...input,
    dishes: input.dishes.map((dish) => ({
      ...dish,
      icon: cardIconSource(dish.icon),
      parts: dish.parts.map((part) => ({ ...part, icon: cardIconSource(part.icon) })),
    })),
  });
  try {
    return await draw(local(input), palette, icons);
  } catch {
    return draw(local(input), palette, new Map());
  }
}
