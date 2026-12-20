import { formatterFor } from "@/i18n/format";
import { DEFAULT_LOCALE, type Locale } from "@/i18n/locales";
import { backendGetFresh } from "@/lib/backend";
import { gameName, SITE_NAME } from "@/lib/seo";
import { SITE_ICON, SITE_ICON_ON_DARK, SITE_URL } from "@/lib/site";
import { cardFonts, glyphFonts } from "./fonts";
import { cardText, type CardModel } from "./model";
import { loadPictures } from "./pictures";
import { renderCard, type CardChrome } from "./render";
import {
  marketCardModel,
  marketCardText,
  minimalCard,
  type MarketCardFormat,
  type MarketCardModel,
  type MarketCardSource,
} from "./market";
import { DOUGH_CARD_ICON } from "./hosts";
import { cardThemeId } from "./card-themes";
import { renderMarketCard } from "./market-render";
import { renderWithFallback } from "./safe-render";
import { SAMPLE_PASSPORT } from "./sample";
import { cardModel, cardWords, homeCard, type CardWords } from "./resolve";

export interface RenderedCard {
  png: ArrayBuffer;
  complete: boolean;
  ms: number;
}

const DOMAIN = new URL(SITE_URL).host;
const KEEP_MS = 6 * 60 * 60 * 1000;
const CACHE_SIZE = 120;
const MAX_RENDERS = 2;
const KEEPING = process.env.NODE_ENV === "production";

const rendered = new Map<string, { at: number; card: RenderedCard }>();
const inFlight = new Map<string, Promise<RenderedCard>>();
let running = 0;
const waiting: (() => void)[] = [];

async function withSlot<T>(work: () => Promise<T>): Promise<T> {
  if (running >= MAX_RENDERS) await new Promise<void>((resolve) => waiting.push(resolve));
  running += 1;
  try {
    return await work();
  } finally {
    running -= 1;
    waiting.shift()?.();
  }
}

function chromeText(words: CardWords): Omit<CardChrome, "logo" | "homeLogo"> {
  return {
    wordmark: SITE_NAME,
    tagline: words.t("shareCard.tagline", { game: gameName(words.locale) }),
    domain: DOMAIN,
  };
}

function pictureUrls(model: CardModel): string[] {
  const art =
    model.art.kind === "picture"
      ? [model.art.src]
      : model.art.kind === "pictures"
        ? model.art.pictures.map((picture) => picture.src)
        : [];
  return [...art, ...model.facts.flatMap((fact) => (fact.pictures ?? []).map((picture) => picture.src))];
}

async function draw(words: CardWords, model: CardModel, strict: boolean): Promise<ArrayBuffer | null> {
  const text = chromeText(words);
  const { fonts, scriptReady, baseReady } = await cardFonts(
    words.locale,
    `${cardText(model)}${text.tagline}${text.wordmark}${text.domain}`,
  );
  if (strict && (!scriptReady || !baseReady)) return null;
  const pictures = await loadPictures([...pictureUrls(model), SITE_ICON_ON_DARK, SITE_ICON]);
  return renderCard(
    model,
    {
      ...text,
      logo: pictures.get(SITE_ICON_ON_DARK) ?? null,
      homeLogo: pictures.get(SITE_ICON) ?? null,
    },
    pictures,
    fonts,
  );
}

async function build(locale: Locale, href: string): Promise<RenderedCard> {
  const started = performance.now();
  const done = (png: ArrayBuffer, complete: boolean) => ({ png, complete, ms: performance.now() - started });
  const words = await cardWords(locale);
  const found = await cardModel(words, href).catch(() => null);
  const own = await draw(words, found ?? homeCard(words), true).catch(() => null);
  if (own) return done(own, found !== null);
  const english = locale === DEFAULT_LOCALE ? words : await cardWords(DEFAULT_LOCALE);
  const fallback = locale === DEFAULT_LOCALE ? found : await cardModel(english, href).catch(() => null);
  const plain = await draw(english, fallback ?? homeCard(english), false).catch(() => null);
  if (plain) return done(plain, false);
  const bare = await renderCard(homeCard(english), { ...chromeText(english), logo: null, homeLogo: null }, new Map(), []);
  return done(bare, false);
}

export function shareCard(locale: Locale, href: string): Promise<RenderedCard> {
  const key = `${locale}${href}`;
  const known = rendered.get(key);
  if (known && Date.now() - known.at < KEEP_MS) {
    rendered.delete(key);
    rendered.set(key, known);
    return Promise.resolve({ ...known.card, ms: 0 });
  }
  const pending = inFlight.get(key);
  if (pending) return pending;
  const work = withSlot(() => build(locale, href))
    .then((card) => {
      if (KEEPING && card.complete) {
        rendered.set(key, { at: Date.now(), card });
        while (rendered.size > CACHE_SIZE) rendered.delete(rendered.keys().next().value!);
      }
      return card;
    })
    .finally(() => inFlight.delete(key));
  inFlight.set(key, work);
  return work;
}

function withPortrait(model: MarketCardModel, pictures: Map<string, string>): MarketCardModel {
  if (model.kind === "minimal") return model;
  const photo = model.photo && pictures.has(model.photo) ? model.photo : null;
  const favorite = model.favorite?.icon && pictures.has(model.favorite.icon) ? model.favorite : null;
  const friends = model.friends.filter((friend) => friend.icon && pictures.has(friend.icon));
  const kept = { ...model, photo, favorite, friends };
  return photo || favorite ? kept : minimalCard(kept);
}

async function renderSource(source: MarketCardSource, format: MarketCardFormat): Promise<ArrayBuffer> {
  const words = await cardWords(DEFAULT_LOCALE);
  const wanted = marketCardModel(source, words.t, (value) => formatterFor(DEFAULT_LOCALE).number(value));
  const urls = [
    ...wanted.crops.flatMap((crop) => crop.icon ?? []),
    ...wanted.friends.flatMap((friend) => friend.icon ?? []),
    ...(wanted.favorite?.icon ? [wanted.favorite.icon] : []),
    ...(wanted.photo ? [wanted.photo] : []),
    ...(wanted.crops.length > 0 ? [DOUGH_CARD_ICON] : []),
  ];
  const pictures = await loadPictures([...urls, SITE_ICON]);
  const model = withPortrait(wanted, pictures);
  const text = marketCardText(model);
  const [{ fonts }, glyphs] = await Promise.all([cardFonts(DEFAULT_LOCALE, text), glyphFonts(text)]);
  return withSlot(() =>
    renderWithFallback(
      (shown) =>
        renderMarketCard(
          shown,
          format,
          pictures.get(SITE_ICON) ?? null,
          pictures,
          [...fonts, ...glyphs],
          cardThemeId(source.theme),
        ),
      model,
    ),
  );
}

export async function marketCard(
  id: string,
  format: MarketCardFormat = "wide",
): Promise<ArrayBuffer | null> {
  const source = await backendGetFresh<MarketCardSource>(
    `/api/editor/market/listings/${encodeURIComponent(id)}/card`,
  );
  return source ? renderSource(source, format) : null;
}

export function samplePassportCard(format: MarketCardFormat = "wide"): Promise<ArrayBuffer> {
  return renderSource(SAMPLE_PASSPORT, format);
}

export async function passportCard(
  token: string,
  format: MarketCardFormat = "wide",
): Promise<ArrayBuffer | null> {
  const source = await backendGetFresh<MarketCardSource>(
    `/api/editor/market/passports/${encodeURIComponent(token)}/card`,
  );
  return source ? renderSource(source, format) : null;
}
