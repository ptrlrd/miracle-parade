import type { CardFact, CardModel } from "./model";

export const TEXT_WIDTH = 600;
export const CONTENT_HEIGHT = 440;
const EYEBROW_HEIGHT = 44;
const GAP = 16;
const FACT_GAP = 14;
const LABEL_HEIGHT = 32;
const VALUE_HEIGHT = 40;
const CHIP_HEIGHT = 66;
const CHIP_GAP = 10;
const CHIP_CHROME = 92;
const CHIP_CHAR = 13.5;
const SUMMARY_SIZE = 31;
const SUMMARY_LINE = SUMMARY_SIZE * 1.3;
const SUMMARY_CHAR = SUMMARY_SIZE * 0.5;
const MAX_SUMMARY_LINES = 4;
const TITLE_LINE = 1.04;

function isWide(char: string): boolean {
  return char.codePointAt(0)! > 0x2e7f;
}

export function textWidth(text: string, size: number, latinShare = 0.52): number {
  return [...text].reduce((sum, char) => sum + size * (isWide(char) ? 1 : latinShare), 0);
}

export function titleSize(title: string): number {
  const units = [...title].reduce((sum, char) => sum + (isWide(char) ? 1.9 : 1), 0);
  if (units <= 12) return 86;
  if (units <= 18) return 76;
  if (units <= 26) return 64;
  if (units <= 36) return 56;
  return 48;
}

export function titleLines(title: string, size: number): number {
  return Math.min(2, Math.max(1, Math.ceil(textWidth(title, size) / TEXT_WIDTH)));
}

export function chipsThatFit(labels: readonly string[], width = TEXT_WIDTH): number {
  let used = 0;
  let count = 0;
  for (const label of labels) {
    const chip = CHIP_CHROME + [...label].reduce((sum, char) => sum + (isWide(char) ? CHIP_CHAR * 1.8 : CHIP_CHAR), 0);
    const next = used + (count > 0 ? CHIP_GAP : 0) + chip;
    if (count > 0 && next > width) break;
    used = next;
    count += 1;
  }
  return count;
}

function factHeight(fact: CardFact): number {
  return LABEL_HEIGHT + (fact.pictures && fact.pictures.length > 0 ? CHIP_HEIGHT : VALUE_HEIGHT);
}

export interface FittedCard {
  model: CardModel;
  titleSize: number;
  summaryLines: number;
}

export function fitCard(model: CardModel): FittedCard {
  const size = titleSize(model.title);
  let used = EYEBROW_HEIGHT + GAP + titleLines(model.title, size) * size * TITLE_LINE;
  const facts: CardFact[] = [];
  for (const fact of model.facts) {
    const pictures = fact.pictures?.slice(0, chipsThatFit(fact.pictures.map((picture) => picture.label)));
    const fitted = pictures ? { ...fact, pictures } : fact;
    const height = (facts.length === 0 ? GAP : FACT_GAP) + factHeight(fitted);
    if (used + height > CONTENT_HEIGHT) break;
    used += height;
    facts.push(fitted);
  }
  const room = Math.floor((CONTENT_HEIGHT - used - GAP) / SUMMARY_LINE);
  const needed = model.summary ? Math.ceil(textWidth(model.summary, SUMMARY_SIZE, SUMMARY_CHAR / SUMMARY_SIZE) / TEXT_WIDTH) : 0;
  const summaryLines = Math.max(0, Math.min(room, needed, MAX_SUMMARY_LINES));
  const { summary, ...rest } = model;
  return {
    model: { ...rest, facts, ...(summary && summaryLines > 0 ? { summary } : {}) },
    titleSize: size,
    summaryLines,
  };
}
