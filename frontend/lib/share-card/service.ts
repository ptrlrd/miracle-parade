import { formatterFor } from "@/i18n/format";
import { DEFAULT_LOCALE, type Locale } from "@/i18n/locales";
import { backendGetFresh } from "@/lib/backend";
import { gameName, SITE_NAME } from "@/lib/seo";
import { SITE_ICON, SITE_ICON_ON_DARK, SITE_URL } from "@/lib/site";
import { asJpeg, composeArt, finishCard, type CardArt } from "./compose";
import { cardFonts, glyphFonts, titleFonts } from "./fonts";
import { keepRecent } from "./kept";
import type { LinkCard } from "./link-card";
import { homeLinkCard, linkCard } from "./link-resolve";
import { cardText, type CardModel } from "./model";
import { renderOverlay } from "./overlay";
import { loadPicture, loadPictures } from "./pictures";
import { renderCard, type CardChrome } from "./render";
import {
  marketCardModel,
  marketCardText,
  withLoadedPhoto,
  type MarketCardFormat,
  type MarketCardSource,
} from "./market";
import { DOUGH_CARD_ICON } from "./hosts";
import { cardThemeId } from "./card-themes";
import { renderMarketCard } from "./market-render";
import { renderWithFallback } from "./safe-render";
import { SAMPLE_PASSPORT } from "./sample";
import { cardModel, cardWords, homeCard, type CardWords } from "./resolve";
import { createSlots } from "./slots";
import { plainTitle } from "./title-fit";
import type { CardImageFormat, CardTarget } from "./url";

export interface RenderedCard {
  image: Uint8Array<ArrayBuffer>;
  type: "image/jpeg" | "image/png";
  complete: boolean;
  ms: number;
}

type Drawing = Omit<RenderedCard, "ms">;

const DOMAIN = new URL(SITE_URL).host;
const KEEP_MS = 6 * 60 * 60 * 1000;
const CACHE_SIZE = 120;
const ART_CACHE_SIZE = 40;
const MAX_RENDERS = 2;
const MAX_WAITING = 8;
const KEEPING = process.env.NODE_ENV === "production";

const finished = keepRecent<Drawing>(CACHE_SIZE, KEEP_MS);
const drawings = keepRecent<Drawing>(CACHE_SIZE, KEEP_MS);
const compositions = keepRecent<CardArt>(ART_CACHE_SIZE, KEEP_MS);
const inFlight = new Map<string, Promise<RenderedCard>>();
const slots = createSlots(MAX_RENDERS);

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

async function artFor(card: LinkCard): Promise<CardArt> {
  const key = JSON.stringify([card.layout, card.backdrop, card.subjects]);
  const known = compositions.get(key);
  if (known) return known;
  const art = await composeArt(card);
  if (KEEPING && art.whole) compositions.set(key, art);
  return art;
}

async function drawLinkCard(
  card: LinkCard,
  locale: Locale,
  format: CardImageFormat,
  strict: boolean,
): Promise<Drawing | null> {
  const key = JSON.stringify([locale, format, card]);
  const known = drawings.get(key);
  if (known) return known;
  const { fonts, ready } = await titleFonts(locale, plainTitle(card.title));
  if (strict && !ready) return null;
  const [art, logo] = await Promise.all([artFor(card), loadPicture(SITE_ICON_ON_DARK)]);
  const overlay = await renderOverlay(card, locale, logo, fonts);
  const drawing: Drawing = {
    image: await finishCard(art.picture, overlay, format),
    type: format === "png" ? "image/png" : "image/jpeg",
    complete: logo !== null && ready && art.whole,
  };
  if (KEEPING && drawing.complete) drawings.set(key, drawing);
  return drawing;
}

async function newDrawing(words: CardWords, href: string, format: CardImageFormat): Promise<Drawing | null> {
  const found = await linkCard(words, href).catch(() => null);
  const own = await drawLinkCard(found ?? homeLinkCard(), words.locale, format, true);
  if (own) return { ...own, complete: own.complete && found !== null };
  const english = await linkCard(await cardWords(DEFAULT_LOCALE), href).catch(() => null);
  const plain = await drawLinkCard(english ?? homeLinkCard(), DEFAULT_LOCALE, format, false);
  return plain && { ...plain, complete: false };
}

async function olderDrawing(words: CardWords, href: string): Promise<ArrayBuffer> {
  const found = await cardModel(words, href).catch(() => null);
  const own = await draw(words, found ?? homeCard(words), true).catch(() => null);
  if (own) return own;
  const english = words.locale === DEFAULT_LOCALE ? words : await cardWords(DEFAULT_LOCALE);
  const fallback = words.locale === DEFAULT_LOCALE ? found : await cardModel(english, href).catch(() => null);
  const plain = await draw(english, fallback ?? homeCard(english), false).catch(() => null);
  return plain ?? renderCard(homeCard(english), { ...chromeText(english), logo: null, homeLogo: null }, new Map(), []);
}

async function build({ locale, href, format }: CardTarget): Promise<Drawing> {
  const words = await cardWords(locale);
  const drawn = await newDrawing(words, href, format).catch(() => null);
  if (drawn) return drawn;
  const png = await olderDrawing(words, href);
  const jpeg = format === "jpeg" ? await asJpeg(png).catch(() => null) : null;
  return jpeg
    ? { image: jpeg, type: "image/jpeg", complete: false }
    : { image: new Uint8Array(png), type: "image/png", complete: false };
}

export function shareCard(target: CardTarget): Promise<RenderedCard> {
  const key = `${target.format}:${target.locale}${target.href}`;
  const known = finished.get(key);
  if (known) return Promise.resolve({ ...known, ms: 0 });
  const pending = inFlight.get(key);
  if (pending) return pending;
  const started = performance.now();
  const work = slots
    .run(() => build(target), MAX_WAITING)
    .then((card) => {
      if (KEEPING && card.complete) finished.set(key, card);
      return { ...card, ms: performance.now() - started };
    })
    .finally(() => inFlight.delete(key));
  inFlight.set(key, work);
  return work;
}

async function renderSource(source: MarketCardSource, format: MarketCardFormat): Promise<ArrayBuffer> {
  const words = await cardWords(DEFAULT_LOCALE);
  const wanted = marketCardModel(source, words.t, (value) => formatterFor(DEFAULT_LOCALE).number(value));
  const urls = [
    ...wanted.crops.flatMap((crop) => crop.icon ?? []),
    ...wanted.friends.flatMap((friend) => friend.icon ?? []),
    ...wanted.activities.flatMap((activity) => activity.icon ?? []),
    ...(wanted.favorite?.icon ? [wanted.favorite.icon] : []),
    ...(wanted.photo ? [wanted.photo] : []),
    ...(wanted.crops.length > 0 ? [DOUGH_CARD_ICON] : []),
  ];
  const pictures = await loadPictures([...urls, SITE_ICON]);
  const model = withLoadedPhoto(wanted, (url) => pictures.has(url));
  const text = marketCardText(model);
  const [{ fonts }, glyphs] = await Promise.all([cardFonts(DEFAULT_LOCALE, text), glyphFonts(text)]);
  return slots.run(() =>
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
