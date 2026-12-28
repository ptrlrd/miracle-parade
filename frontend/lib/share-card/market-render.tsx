import type { CSSProperties, ReactElement, ReactNode } from "react";
import { ImageResponse } from "next/og";
import { withinDeadline } from "./symbols";
import { GLYPH_FAMILIES, HEADING_FONT, TEXT_FONT, type CardFont } from "./fonts";
import { MAX_CARD_FRIENDS, type MarketCardFormat, type MarketCardModel } from "./market";
import { DOUGH_CARD_ICON } from "./hosts";
import { CardThemeArt } from "./card-theme-art";
import { cardTheme, cardThemeFill, DEFAULT_CARD_THEME, type CardColors, type CardThemeId } from "./card-themes";

export const MARKET_CARD_SIZE = {
  wide: { width: 1200, height: 630 },
  tall: { width: 1080, height: 1350 },
} as const;

const GLYPHS = GLYPH_FAMILIES.map((family) => `"${family}"`).join(", ");
const HEADING = `"${HEADING_FONT}", ${GLYPHS}`;
const TEXT = `"${TEXT_FONT}", ${GLYPHS}`;
const CJK_GLYPH = /[ᄀ-ᇿ⺀-鿿ꥠ-꥿가-퟿豈-﫿＀-￯]/u;

export function textUnits(text: string): number {
  return [...text].reduce((sum, char) => sum + (CJK_GLYPH.test(char) ? 1.02 : 0.58), 0) || 1;
}

export function nameFit(text: string, width: number, largest: number, smallest: number) {
  const units = textUnits(text);
  const single = Math.floor(width / units);
  if (single >= smallest) return { size: Math.min(largest, single), lines: 1 };
  return { size: Math.max(smallest - 4, Math.min(smallest, Math.floor((width * 2) / units))), lines: 2 };
}

const CODE_GLYPH_WIDTHS: Record<string, number> = {
  A: 0.753, B: 0.695, C: 0.684, D: 0.774, E: 0.605, F: 0.57, G: 0.742, H: 0.78, I: 0.297, J: 0.372,
  K: 0.688, L: 0.573, M: 0.876, N: 0.753, O: 0.796, P: 0.664, Q: 0.796, R: 0.696, S: 0.641, T: 0.632,
  U: 0.743, V: 0.727, W: 1.12, X: 0.685, Y: 0.631, Z: 0.615,
  a: 0.557, b: 0.61, c: 0.478, d: 0.61, e: 0.549, f: 0.382, g: 0.615, h: 0.595, i: 0.268, j: 0.273,
  k: 0.558, l: 0.333, m: 0.889, n: 0.595, o: 0.589, p: 0.61, q: 0.61, r: 0.412, s: 0.492, t: 0.404,
  u: 0.59, v: 0.534, w: 0.861, x: 0.559, y: 0.533, z: 0.48,
  "-": 0.44,
};
const CODE_DIGIT_WIDTH = 0.6;
const CODE_WIDEST_GLYPH = 1.12;
const CODE_SAFETY = 1.04;

export function codeUnits(code: string) {
  return [...code].reduce(
    (sum, char) => sum + (/[0-9]/.test(char) ? CODE_DIGIT_WIDTH : (CODE_GLYPH_WIDTHS[char] ?? CODE_WIDEST_GLYPH)),
    0,
  );
}

export function starCodeSize(code: string, width: number, largest: number, smallest: number, spacing: number) {
  const characters = [...code].length;
  const fitted = Math.floor((width - spacing * characters) / (codeUnits(code) * CODE_SAFETY || 1));
  return Math.max(smallest, Math.min(largest, fitted));
}

const PRICE_DIGIT = 0.55;
const ROW_SAFETY = 8;

export function priceRowSizes(height: number, nameCap: number, priceCap: number, scale = 1) {
  return {
    name: Math.min(Math.round(height * 0.47 * scale), nameCap),
    price: Math.min(Math.round(height * 0.62 * scale), priceCap),
  };
}

function chromeHeight(height: number, cap: number): number {
  return Math.min(height, cap);
}

export function priceNameRoom(rowWidth: number, height: number, price: string, priceSize: number, cap: number): number {
  const base = chromeHeight(height, cap);
  const fixed = 2 + (height * 0.34 + 5) + (base - 10) + base * 0.5 + 3 * base * 0.24;
  return Math.floor(rowWidth - fixed - [...price].length * priceSize * PRICE_DIGIT - ROW_SAFETY);
}

export function priceNameLayout(name: string, room: number, size: number, height: number) {
  const units = textUnits(name);
  if (units * size <= room) return { size, lines: 1 };
  const floor = Math.max(15, Math.round(size * 0.78));
  const single = Math.floor(room / units);
  if (single >= floor) return { size: single, lines: 1 };
  const options = [2, 3].map((lines) => ({
    lines,
    size: Math.max(12, Math.min(size, Math.floor((height - 12) / (lines * 1.1 + 0.1)), Math.floor((room * lines * 0.85) / units))),
  }));
  return options.find((option) => option.size >= 18) ?? options.reduce((best, option) => (option.size > best.size ? option : best));
}

const row = (extra: CSSProperties = {}): CSSProperties => ({ display: "flex", flexDirection: "row", ...extra });
const col = (extra: CSSProperties = {}): CSSProperties => ({ display: "flex", flexDirection: "column", ...extra });

function Picture({ src, size, round, fit = "cover" }: { src: string; size: number; round?: boolean; fit?: "cover" | "contain" }) {
  return (
    <div
      style={{
        display: "flex",
        width: size,
        height: size,
        flexShrink: 0,
        overflow: "hidden",
        borderRadius: round ? size : size * 0.22,
      }}
    >
      {/* eslint-disable-next-line @next/next/no-img-element, jsx-a11y/alt-text */}
      <img src={src} width={size} height={size} style={{ objectFit: fit }} />
    </div>
  );
}

function Initial({ name, size, c }: { name: string; size: number; c: CardColors }) {
  const letter = ([...name.trim()][0] ?? "?").toLocaleUpperCase();
  return (
    <div
      style={{
        display: "flex",
        alignItems: "center",
        justifyContent: "center",
        width: size,
        height: size,
        flexShrink: 0,
        borderRadius: size,
        backgroundColor: c.tileFill,
        border: `${Math.max(1, Math.round(size * 0.03))}px solid ${c.tileEdge}`,
        fontFamily: HEADING,
        fontWeight: 800,
        fontSize: Math.round(size * 0.5),
        lineHeight: 1,
        color: c.inkSoft,
      }}
    >
      {letter}
    </div>
  );
}

function StampText({ children, size, c }: { children: string; size: number; c: CardColors }) {
  return (
    <div
      style={{
        display: "flex",
        fontFamily: TEXT,
        fontWeight: 800,
        fontSize: size,
        lineHeight: 1.1,
        whiteSpace: "nowrap",
        letterSpacing: size * 0.12,
        textTransform: "uppercase",
        color: c.gold,
      }}
    >
      {children}
    </div>
  );
}

function Stamp({ size, top, bottom, c }: { size: number; top: string; bottom: string; c: CardColors }) {
  const small = Math.round(size * 0.092);
  const star = Math.round(size * 0.26);
  return (
    <div
      style={{
        ...row({ alignItems: "center", justifyContent: "center" }),
        width: size,
        height: size,
        borderRadius: size,
        border: `${Math.max(2, Math.round(size * 0.022))}px solid ${c.gold}`,
        transform: "rotate(-9deg)",
      }}
    >
      <div
        style={{
          ...col({ alignItems: "center", justifyContent: "center", gap: Math.round(size * 0.05) }),
          width: size * 0.78,
          height: size * 0.78,
          borderRadius: size,
          border: `1px solid ${c.goldSoft}`,
        }}
      >
        <StampText size={small} c={c}>{top}</StampText>
        <svg width={star} height={star} viewBox="0 0 24 24">
          <path d="M12 1.8l3 6.6 7.2.8-5.4 4.9 1.5 7.1L12 17.4l-6.3 3.8 1.5-7.1L1.8 9.2 9 8.4z" fill={c.gold} />
        </svg>
        <StampText size={small} c={c}>{bottom}</StampText>
      </div>
    </div>
  );
}

function Label({ children, size, c }: { children: string; size: number; c: CardColors }) {
  return (
    <div
      style={{
        display: "flex",
        fontFamily: TEXT,
        fontWeight: 800,
        fontSize: size,
        lineHeight: 1.1,
        letterSpacing: size * 0.22,
        textTransform: "uppercase",
        color: c.inkFaint,
      }}
    >
      {children}
    </div>
  );
}

function Field({
  label,
  value,
  size,
  labelSize,
  gold,
  spacing,
  lines = 1,
  last,
  nowrap,
  c,
}: {
  label: string;
  value: string;
  size: number;
  labelSize: number;
  gold?: boolean;
  spacing?: number;
  lines?: number;
  last?: boolean;
  nowrap?: boolean;
  c: CardColors;
}) {
  return (
    <div
      style={{
        ...col({ gap: Math.round(labelSize * 0.35) }),
        paddingBottom: last ? 0 : Math.round(size * 0.28),
        borderBottom: last ? "none" : `1px solid ${c.rule}`,
      }}
    >
      <Label size={labelSize} c={c}>{label}</Label>
      <div
        style={{
          display: "flex",
          fontFamily: gold ? HEADING : TEXT,
          fontWeight: 800,
          fontSize: size,
          lineHeight: 1.1,
          letterSpacing: spacing ?? 0,
          color: gold ? c.gold : c.ink,
          maxHeight: Math.round(size * 1.15 * lines),
          overflow: "hidden",
          ...(nowrap ? { whiteSpace: "nowrap" } : { wordBreak: "break-word" }),
        }}
      >
        {value}
      </div>
    </div>
  );
}

function PhotoFrame({
  width,
  height,
  model,
  pictures,
  scale,
  logo,
  c,
}: {
  width: number;
  height: number;
  model: MarketCardModel;
  pictures: Map<string, string>;
  scale: number;
  logo: string | null;
  c: CardColors;
}) {
  const favorite = model.favorite;
  const portrait = favorite?.icon ? pictures.get(favorite.icon) : undefined;
  const photo = model.photo ? pictures.get(model.photo) : undefined;
  const picture = Math.round(width * 0.66);
  const radius = 26 * scale;
  return (
    <div
      style={{
        position: "relative",
        ...col({ alignItems: "center", justifyContent: "center", gap: 12 * scale }),
        width,
        height,
        flexShrink: 0,
        overflow: "hidden",
        borderRadius: radius,
        backgroundColor: c.tileFill,
      }}
    >
      {photo ? (
        <div style={{ position: "absolute", left: 0, top: 0, display: "flex", width, height }}>
          {/* eslint-disable-next-line @next/next/no-img-element, jsx-a11y/alt-text */}
          <img src={photo} width={width} height={height} style={{ objectFit: "cover" }} />
        </div>
      ) : favorite ? (
        <div style={{ display: "flex", flexDirection: "column", alignItems: "center", gap: 12 * scale }}>
          <div
            style={{
              display: "flex",
              padding: 5 * scale,
              borderRadius: picture,
              border: `${3 * scale}px solid ${c.gold}`,
              backgroundColor: c.portraitFill,
            }}
          >
            {portrait ? <Picture src={portrait} size={picture} round /> : <Initial name={favorite.name} size={picture} c={c} />}
          </div>
          <div style={col({ alignItems: "center", gap: 2 * scale })}>
            <Label size={13 * scale} c={c}>{model.labels.favorite}</Label>
            <div style={{ display: "flex", fontFamily: HEADING, fontWeight: 800, fontSize: 30 * scale, lineHeight: 1.1, color: c.ink }}>
              {favorite.name}
            </div>
          </div>
        </div>
      ) : model.frame && logo ? (
        <div style={{ display: "flex", opacity: 0.55 }}>
          <Picture src={logo} size={Math.round(width * 0.6)} fit="contain" />
        </div>
      ) : null}
      <div
        style={{
          position: "absolute",
          left: 0,
          top: 0,
          display: "flex",
          width,
          height,
          borderRadius: radius,
          border: `${Math.max(2, 2.5 * scale)}px solid ${c.goldSoft}`,
        }}
      />
    </div>
  );
}

function pillPadding(height: number): string {
  return `0 ${Math.round(height * 0.34)}px 0 5px`;
}

function PriceRow({
  crop,
  height,
  picture,
  dough,
  nameCap,
  priceCap,
  rowWidth,
  chromeCap,
  typeScale,
  c,
}: {
  crop: MarketCardModel["crops"][number];
  rowWidth: number;
  chromeCap: number;
  typeScale: number;
  height: number;
  picture: string | undefined;
  dough: string | undefined;
  nameCap: number;
  priceCap: number;
  c: CardColors;
}) {
  const base = chromeHeight(height, chromeCap);
  const chip = base - 10;
  const coin = Math.round(base * 0.5);
  const sizes = priceRowSizes(height, nameCap, priceCap, typeScale);
  const name = priceNameLayout(crop.name, priceNameRoom(rowWidth, height, crop.price, sizes.price, chromeCap), sizes.name, height);
  return (
    <div
      style={{
        ...row({ alignItems: "center", gap: base * 0.24 }),
        flexGrow: 1,
        flexBasis: 0,
        minWidth: 0,
        height,
        padding: pillPadding(height),
        borderRadius: height * 0.4,
        backgroundColor: c.tileFill,
        border: `1px solid ${c.tileEdge}`,
      }}
    >
      <div
        style={{
          ...row({ alignItems: "center", justifyContent: "center" }),
          width: chip,
          height: chip,
          flexShrink: 0,
          borderRadius: chip * 0.34,
          backgroundColor: c.chipFill,
        }}
      >
        {picture ? <Picture src={picture} size={Math.round(chip * 0.84)} fit="contain" /> : null}
      </div>
      <div
        style={{
          display: "flex",
          flexGrow: 1,
          minWidth: 0,
          fontFamily: TEXT,
          fontWeight: 800,
          fontSize: name.size,
          lineHeight: 1.1,
          color: c.ink,
          overflow: "hidden",
          ...(name.lines === 1
            ? { whiteSpace: "nowrap" }
            : { flexBasis: 0, maxHeight: Math.ceil(name.size * 1.1 * name.lines), wordBreak: "break-word" }),
        }}
      >
        {crop.name}
      </div>
      {dough ? (
        <Picture src={dough} size={coin} fit="contain" />
      ) : (
        <div
          style={{
            width: coin,
            height: coin,
            flexShrink: 0,
            borderRadius: coin,
            backgroundColor: c.coin,
            border: `${Math.max(2, Math.round(coin * 0.14))}px solid ${c.coinEdge}`,
          }}
        />
      )}
      <div
        style={{
          display: "flex",
          fontFamily: HEADING,
          fontWeight: 800,
          fontSize: sizes.price,
          lineHeight: 1.1,
          color: c.gold,
        }}
      >
        {crop.price}
      </div>
    </div>
  );
}

const CREDIT_GAP = 2;

function creditRoom(model: MarketCardModel, noteSize: number): number {
  return model.scanned ? Math.ceil(noteSize * 1.1) + CREDIT_GAP : 0;
}

function Prices({
  model,
  pictures,
  heading,
  noteSize,
  rowHeight,
  rowGap,
  columns,
  nameCap,
  priceCap,
  width,
  chromeCap = 72,
  typeScale = 1,
  stacksCredit = false,
  c,
}: {
  model: MarketCardModel;
  stacksCredit?: boolean;
  width: number;
  chromeCap?: number;
  typeScale?: number;
  pictures: Map<string, string>;
  heading: number;
  noteSize: number;
  nameCap: number;
  priceCap: number;
  rowHeight: number;
  rowGap: number;
  columns: 1 | 2;
  c: CardColors;
}) {
  const heads = model.scanned && stacksCredit ? col({ gap: CREDIT_GAP }) : row({ alignItems: "center", justifyContent: "space-between", gap: 12 });
  const lines: MarketCardModel["crops"][] = [];
  for (let at = 0; at < model.crops.length; at += columns) lines.push(model.crops.slice(at, at + columns));
  return (
    <div style={col({ gap: rowGap + 2, minWidth: 0 })}>
      <div style={heads}>
        <div style={{ display: "flex", fontFamily: HEADING, fontWeight: 800, fontSize: heading, lineHeight: 1.1, color: c.ink }}>
          {model.labels.prices}
        </div>
        <div style={{ display: "flex", fontFamily: TEXT, fontWeight: 700, fontSize: noteSize, lineHeight: 1.1, color: c.inkSoft }}>
          {model.note}
        </div>
      </div>
      {lines.map((line, at) => (
        <div key={at} style={row({ gap: rowGap })}>
          {line.map((crop, index) => (
            <PriceRow
              key={index}
              crop={crop}
              height={rowHeight}
              picture={crop.icon ? pictures.get(crop.icon) : undefined}
              dough={pictures.get(DOUGH_CARD_ICON)}
              nameCap={nameCap}
              priceCap={priceCap}
              chromeCap={chromeCap}
              typeScale={typeScale}
              rowWidth={Math.floor((width - rowGap * (columns - 1)) / columns)}
              c={c}
            />
          ))}
          {line.length < columns ? (
            <div style={{ display: "flex", flexGrow: 1, flexBasis: 0, minWidth: 0, padding: pillPadding(rowHeight) }} />
          ) : null}
        </div>
      ))}
    </div>
  );
}

function Friends({
  model,
  pictures,
  heading,
  tile,
  portrait,
  nameSize,
  gap,
  c,
}: {
  model: MarketCardModel;
  pictures: Map<string, string>;
  heading: number;
  tile: number;
  portrait: number;
  nameSize: number;
  gap: number;
  c: CardColors;
}) {
  return (
    <div style={col({ gap: gap * 0.6 })}>
      <div style={{ display: "flex", fontFamily: HEADING, fontWeight: 800, fontSize: heading, lineHeight: 1.1, color: c.ink }}>
        {model.labels.friends}
      </div>
      <div style={row({ gap })}>
        {model.friends.map((friend, at) => {
          const src = friend.icon ? pictures.get(friend.icon) : undefined;
          return (
            <div
              key={at}
              style={{
                ...col({ alignItems: "center", justifyContent: "center", gap: tile * 0.04 }),
                flexGrow: 1,
                flexBasis: 0,
                minWidth: 0,
                height: tile,
                borderRadius: tile * 0.16,
                backgroundColor: c.tileFill,
                border: `1px solid ${c.tileEdge}`,
              }}
            >
              <div
                style={{
                  display: "flex",
                  padding: Math.max(2, portrait * 0.05),
                  borderRadius: portrait,
                  border: `${Math.max(2, Math.round(portrait * 0.045))}px solid ${c.gold}`,
                  backgroundColor: c.portraitFill,
                }}
              >
                {src ? <Picture src={src} size={portrait} round /> : <Initial name={friend.name} size={portrait} c={c} />}
              </div>
              <div
                style={{
                  display: "flex",
                  fontFamily: TEXT,
                  fontWeight: 800,
                  fontSize: nameSize,
                  lineHeight: 1.1,
                  color: c.ink,
                  whiteSpace: "nowrap",
                }}
              >
                {friend.name}
              </div>
            </div>
          );
        })}
        {Array.from({ length: Math.max(0, MAX_CARD_FRIENDS - model.friends.length) }, (_, at) => (
          <div key={`empty-${at}`} style={{ display: "flex", flexGrow: 1, flexBasis: 0 }} />
        ))}
      </div>
    </div>
  );
}

function Header({
  model,
  logo,
  kicker,
  title,
  logoSize,
  stamp,
  stampTop,
  stampRight,
  c,
}: {
  model: MarketCardModel;
  logo: string | null;
  kicker: number;
  title: number;
  logoSize: number;
  stamp: number;
  stampTop: number;
  stampRight: number;
  c: CardColors;
}) {
  return (
    <>
      <div style={row({ alignItems: "center", gap: logoSize * 0.22 })}>
        {logo ? <Picture src={logo} size={logoSize} fit="contain" /> : null}
        <div style={col({ gap: 2 })}>
          <div
            style={{
              display: "flex",
              fontFamily: TEXT,
              fontWeight: 800,
              fontSize: kicker,
              lineHeight: 1.1,
              letterSpacing: kicker * 0.26,
              textTransform: "uppercase",
              color: c.gold,
            }}
          >
            {model.kicker}
          </div>
          <div style={{ display: "flex", fontFamily: HEADING, fontWeight: 800, fontSize: title, lineHeight: 1.05, color: c.ink }}>
            {model.heading}
          </div>
        </div>
      </div>
      <div style={{ position: "absolute", top: stampTop, right: stampRight, display: "flex" }}>
        <Stamp size={stamp} top={model.stamp.top} bottom={model.stamp.bottom} c={c} />
      </div>
    </>
  );
}

const ACTIVITY_PLATE = 5;
const ACTIVITY_ROOM = { wide: 850, tall: 956 } as const;
const ACTIVITY_ICON_RATIO = 1.25;
const ACTIVITY_PART_GAP = 0.5;
const ACTIVITY_ITEM_GAP = 0.9;

function clipToWidth(text: string, width: number, size: number): string {
  if (textUnits(text) * size <= width) return text;
  const letters = [...text];
  while (letters.length > 1 && textUnits(letters.join("") + "…") * size > width) letters.pop();
  return letters.join("").trimEnd() + "…";
}

export interface ActivityPlan {
  size: number;
  names: string[];
  heading: boolean;
  wrapWidth: number | null;
  height: number;
}

export function activityPlan(
  names: string[],
  heading: string,
  room: number,
  largest: number,
  smallest: number,
  wrapSize?: number,
): ActivityPlan {
  const chrome = (size: number, withHeading: boolean) =>
    (ACTIVITY_ICON_RATIO + ACTIVITY_PART_GAP) * size * names.length +
    ACTIVITY_ITEM_GAP * size * (names.length - 1) +
    (withHeading ? [...heading].length * size * 0.62 + size * 0.9 : 0);
  const text = (size: number) => names.reduce((sum, name) => sum + textUnits(name) * size, 0);
  const fits = (size: number, withHeading: boolean) => chrome(size, withHeading) + text(size) <= room;
  const single = (size: number, withHeading: boolean, shown: string[]): ActivityPlan => ({
    size,
    names: shown,
    heading: withHeading,
    wrapWidth: null,
    height: Math.round(Math.round(size * ACTIVITY_ICON_RATIO) * 1.1),
  });
  const comfortable = Math.ceil(largest * 0.7);
  if (heading) {
    for (let size = largest; size >= comfortable; size -= 1) if (fits(size, true)) return single(size, true, names);
  }
  for (let size = largest; size >= comfortable; size -= 1) if (fits(size, false)) return single(size, false, names);
  if (wrapSize) {
    const labelAt = (size: number) => Math.max(0, Math.floor((room - chrome(size, false)) / names.length));
    const wordsFit = (size: number) =>
      names.every((name) => name.split(" ").every((word) => textUnits(word) * size <= labelAt(size)));
    let wrapped = wrapSize;
    while (wrapped > smallest && !wordsFit(wrapped)) wrapped -= 1;
    const labelWidth = labelAt(wrapped);
    return {
      size: wrapped,
      names: names.map((name) =>
        clipToWidth(
          name
            .split(" ")
            .map((word) => clipToWidth(word, labelWidth, wrapped))
            .join(" "),
          labelWidth * 1.85,
          wrapped,
        ),
      ),
      heading: false,
      wrapWidth: labelWidth,
      height: Math.round(wrapped * 1.1 * 2),
    };
  }
  for (let size = comfortable - 1; size >= smallest; size -= 1) if (fits(size, false)) return single(size, false, names);
  const share = Math.max(0, room - chrome(smallest, false)) / names.length;
  return single(smallest, false, names.map((name) => clipToWidth(name, share, smallest)));
}

function Activities({
  model,
  pictures,
  plan,
  left,
  bottom,
  c,
}: {
  model: MarketCardModel;
  pictures: Map<string, string>;
  plan: ActivityPlan | null;
  left: number;
  bottom: number;
  c: CardColors;
}) {
  if (!plan) return null;
  const icon = Math.round(plan.size * ACTIVITY_ICON_RATIO);
  return (
    <div
      style={{
        position: "absolute",
        left: left - ACTIVITY_PLATE * 2,
        bottom: bottom - ACTIVITY_PLATE,
        ...row({ alignItems: "center", gap: plan.size * ACTIVITY_ITEM_GAP }),
        height: plan.height + ACTIVITY_PLATE * 2,
        padding: `0 ${ACTIVITY_PLATE * 2}px`,
        borderRadius: Math.round((plan.height + ACTIVITY_PLATE * 2) * 0.32),
        backgroundColor: c.tileFill,
      }}
    >
      {plan.heading ? (
        <div
          style={{
            display: "flex",
            fontFamily: TEXT,
            fontWeight: 800,
            fontSize: Math.round(plan.size * 0.7),
            lineHeight: 1.1,
            letterSpacing: plan.size * 0.7 * 0.18,
            textTransform: "uppercase",
            color: c.inkFaint,
          }}
        >
          {model.labels.activities}
        </div>
      ) : null}
      {model.activities.map((activity, at) => {
        const src = activity.icon ? pictures.get(activity.icon) : undefined;
        return (
          <div key={at} style={row({ alignItems: "center", gap: plan.size * ACTIVITY_PART_GAP })}>
            {src ? (
              <div
                style={{
                  ...row({ alignItems: "center", justifyContent: "center" }),
                  width: icon,
                  height: icon,
                  flexShrink: 0,
                  borderRadius: icon * 0.3,
                  backgroundColor: c.chipFill,
                }}
              >
                <Picture src={src} size={Math.round(icon * 0.84)} fit="contain" />
              </div>
            ) : null}
            <div
              style={{
                display: "flex",
                fontFamily: TEXT,
                fontWeight: 800,
                fontSize: plan.size,
                lineHeight: 1.05,
                color: c.ink,
                ...(plan.wrapWidth
                  ? { width: plan.wrapWidth, maxHeight: Math.ceil(plan.size * 1.05 * 2), overflow: "hidden" }
                  : { whiteSpace: "nowrap" }),
              }}
            >
              {plan.names[at]}
            </div>
          </div>
        );
      })}
    </div>
  );
}

function activitiesOf(model: MarketCardModel, room: number, largest: number, smallest: number, wrapSize?: number) {
  return model.activities.length === 0
    ? null
    : activityPlan(
        model.activities.map((activity) => activity.name),
        model.labels.activities,
        room,
        largest,
        smallest,
        wrapSize,
      );
}

function Domain({
  model,
  size,
  right,
  bottom,
  c,
}: {
  model: MarketCardModel;
  size: number;
  right: number;
  bottom: number;
  c: CardColors;
}) {
  return (
    <div
      style={{
        position: "absolute",
        right,
        bottom,
        display: "flex",
        fontFamily: TEXT,
        fontWeight: 800,
        fontSize: size,
        lineHeight: 1.1,
        color: c.inkSoft,
      }}
    >
      {model.domain}
    </div>
  );
}

function Panel({
  width,
  height,
  radius,
  padding,
  theme,
  children,
}: {
  width: number;
  height: number;
  radius: number;
  padding: string;
  theme: CardThemeId;
  children: ReactNode;
}) {
  const c = cardTheme(theme).colors;
  const fill = cardThemeFill(theme);
  if (!fill) {
    return (
      <div
        style={{
          position: "relative",
          ...col({ padding }),
          width,
          height,
          borderRadius: radius,
          backgroundColor: c.panel,
          border: `2px solid ${c.edge}`,
        }}
      >
        {children}
      </div>
    );
  }
  return (
    <div
      style={{
        position: "relative",
        ...col({ overflow: "hidden" }),
        width,
        height,
        borderRadius: radius,
        backgroundImage: fill,
        border: `2px solid ${c.edge}`,
      }}
    >
      <CardThemeArt theme={theme} width={width - 4} height={height - 4} radius={radius} />
      <div style={{ position: "relative", ...col({ padding }), width: width - 4, height: height - 4 }}>{children}</div>
    </div>
  );
}

interface CardProps {
  model: MarketCardModel;
  logo: string | null;
  pictures: Map<string, string>;
  theme: CardThemeId;
}

function Rule({ top, bottom, c }: { top: number; bottom: number; c: CardColors }) {
  return <div style={{ display: "flex", height: 1, marginTop: top, marginBottom: bottom, backgroundColor: c.rule }} />;
}

function Divider({ height, vertical, c }: { height?: number; vertical?: boolean; c: CardColors }) {
  return vertical ? (
    <div style={{ display: "flex", width: 0, borderLeft: `2px solid ${c.rule}`, marginTop: 4, height }} />
  ) : (
    <div style={{ display: "flex", height: 0, marginTop: 26, marginBottom: 24, borderTop: `2px solid ${c.rule}` }} />
  );
}

function WideCard({ model, logo, pictures, theme }: CardProps) {
  const c = cardTheme(theme).colors;
  const { width, height } = MARKET_CARD_SIZE.wide;
  const identityWidth = 300;
  const name = nameFit(model.player, identityWidth, 56, 34);
  const hasFriends = model.friends.length > 0;
  const hasPrices = model.crops.length > 0;
  const bodyHeight = model.activities.length > 0 ? 420 : 440;
  const friendsBlock = hasFriends ? 30 + 6 + 100 + 14 : 0;
  const rowsHeight = bodyHeight - 34 - 8 - friendsBlock - 8 - creditRoom(model, 16);
  const count = Math.max(1, model.crops.length);
  const gap = count > 3 ? 7 : 10;
  const rowHeight = Math.min(hasFriends ? 72 : 88, Math.floor((rowsHeight - gap * (count - 1)) / count));
  return (
    <Panel width={width} height={height} radius={44} padding="28px 44px 0" theme={theme}>
      <Header model={model} logo={logo} kicker={18} title={50} logoSize={66} stamp={108} stampTop={12} stampRight={40} c={c} />
      <Rule top={14} bottom={16} c={c} />
      <div style={row({ gap: 28, height: bodyHeight })}>
        <PhotoFrame width={314} height={bodyHeight} model={model} pictures={pictures} scale={0.9} logo={logo} c={c} />
        <div style={col({ width: identityWidth, flexShrink: 0, gap: 12 })}>
          <Field label={model.labels.name} value={model.player} size={name.size} labelSize={15} gold lines={name.lines} c={c} />
          {model.uid ? <Field label={model.labels.uid} value={model.uid} size={34} labelSize={15} spacing={3} nowrap c={c} /> : null}
          {model.starCode ? (
            <Field
              c={c}
              label={model.labels.starCode}
              value={model.starCode}
              size={starCodeSize(model.starCode, identityWidth, 34, 14, 3)}
              labelSize={15}
              spacing={3}
              nowrap
            />
          ) : null}
          <Field label={model.labels.issued} value={model.issued} size={28} labelSize={15} last c={c} />
        </div>
        {hasPrices || hasFriends ? <Divider vertical height={bodyHeight - 16} c={c} /> : null}
        <div style={col({ flexGrow: 1, minWidth: 0, gap: 14, justifyContent: hasPrices ? "flex-start" : "center" })}>
          {hasPrices ? (
            <Prices
              c={c}
              model={model}
              pictures={pictures}
              heading={30}
              noteSize={16}
              stacksCredit
              rowHeight={rowHeight}
              rowGap={gap}
              columns={1}
              width={408}
              nameCap={31}
              priceCap={44}
            />
          ) : null}
          {hasFriends ? (
            <Friends
              c={c}
              model={model}
              pictures={pictures}
              heading={hasPrices ? 28 : 34}
              tile={hasPrices ? 100 : 170}
              portrait={hasPrices ? 50 : 88}
              nameSize={hasPrices ? 20 : 26}
              gap={10}
            />
          ) : null}
        </div>
      </div>
      <Activities model={model} pictures={pictures} plan={activitiesOf(model, ACTIVITY_ROOM.wide, 30, 18)} left={44} bottom={20} c={c} />
      <Domain model={model} size={22} right={44} bottom={20} c={c} />
    </Panel>
  );
}

function TallCard({ model, logo, pictures, theme }: CardProps) {
  const c = cardTheme(theme).colors;
  const { width, height } = MARKET_CARD_SIZE.tall;
  const identityWidth = 500;
  const name = nameFit(model.player, identityWidth, 64, 40);
  const hasFriends = model.friends.length > 0;
  const hasPrices = model.crops.length > 0;
  const lines = Math.max(1, model.crops.length);
  const friendsBlock = hasFriends ? 44 + 10 + 140 + 24 : 0;
  const activities = activitiesOf(model, ACTIVITY_ROOM.tall, 46, 28, 36);
  const activitiesRoom = activities ? activities.height + 32 : 0;
  const rowsHeight = 1242 - 127 - 462 - 52 - 58 - (hasFriends ? 0 : 40) - friendsBlock - (hasFriends ? 20 : 0) - activitiesRoom;
  const gap = hasFriends ? 12 : 18;
  const rowHeight = Math.min(128, Math.floor((rowsHeight - gap * (lines - 1)) / lines));
  return (
    <Panel width={width} height={height} radius={56} padding={`44px 52px ${64 + activitiesRoom}px`} theme={theme}>
      <Header model={model} logo={logo} kicker={24} title={62} logoSize={78} stamp={108} stampTop={28} stampRight={52} c={c} />
      <Rule top={22} bottom={26} c={c} />
      <div style={row({ gap: 36, height: 462 })}>
        <PhotoFrame width={330} height={462} model={model} pictures={pictures} scale={1.2} logo={logo} c={c} />
        <div style={col({ width: identityWidth, justifyContent: "center", gap: 30, flexGrow: 1 })}>
          <Field label={model.labels.name} value={model.player} size={name.size} labelSize={20} gold lines={name.lines} c={c} />
          {model.uid ? <Field label={model.labels.uid} value={model.uid} size={46} labelSize={20} spacing={4} nowrap c={c} /> : null}
          {model.starCode ? (
            <Field
              c={c}
              label={model.labels.starCode}
              value={model.starCode}
              size={starCodeSize(model.starCode, identityWidth, 46, 18, 4)}
              labelSize={20}
              spacing={4}
              nowrap
            />
          ) : null}
          <Field label={model.labels.issued} value={model.issued} size={38} labelSize={20} last c={c} />
        </div>
      </div>
      {hasPrices ? <Divider c={c} /> : null}
      {hasPrices ? (
        <Prices
          c={c}
          model={model}
          pictures={pictures}
          heading={40}
          noteSize={22}
          rowHeight={rowHeight}
          rowGap={gap}
          columns={1}
          width={972}
          chromeCap={96}
          typeScale={1.2}
          nameCap={48}
          priceCap={64}
        />
      ) : null}
      <div style={{ display: "flex", flexGrow: 1 }} />
      {hasFriends ? (
        <Friends c={c} model={model} pictures={pictures} heading={40} tile={140} portrait={78} nameSize={28} gap={16} />
      ) : null}
      {hasPrices ? null : <div style={{ display: "flex", flexGrow: 1 }} />}
      <Activities model={model} pictures={pictures} plan={activities} left={52} bottom={76} c={c} />
      <Domain model={model} size={30} right={52} bottom={24} c={c} />
    </Panel>
  );
}

function MinimalCard({ model, logo, pictures, theme }: CardProps) {
  const c = cardTheme(theme).colors;
  const { width, height } = MARKET_CARD_SIZE.wide;
  const bodyHeight = model.activities.length > 0 ? 420 : 440;
  const identityWidth = 480;
  const named = model.typedName !== "";
  const hasPrices = model.crops.length > 0;
  const codeSize = starCodeSize(model.starCode, identityWidth, 80, 18, 3);
  const name = nameFit(model.typedName, 500, 52, 34);
  const count = Math.max(1, model.crops.length);
  const gap = count > 3 ? 8 : 12;
  const rowsHeight = bodyHeight - 56 - creditRoom(model, 19);
  const rowHeight = Math.min(112, Math.floor((rowsHeight - gap * (count - 1)) / count));
  return (
    <Panel width={width} height={height} radius={44} padding="28px 44px 0" theme={theme}>
      <Header model={model} logo={logo} kicker={18} title={50} logoSize={66} stamp={108} stampTop={12} stampRight={40} c={c} />
      <Rule top={14} bottom={16} c={c} />
      <div style={row({ gap: 30, height: bodyHeight })}>
        <div style={col({ width: identityWidth, flexShrink: 0, justifyContent: "center", gap: 26 })}>
          {named ? <Field label={model.labels.name} value={model.typedName} size={name.size} labelSize={20} gold lines={name.lines} c={c} /> : null}
          {model.starCode ? (
            <Field label={model.labels.starCode} value={model.starCode} size={codeSize} labelSize={20} spacing={3} nowrap c={c} />
          ) : null}
          <Field label={model.labels.issued} value={model.issued} size={36} labelSize={20} last c={c} />
        </div>
        {hasPrices ? <Divider vertical height={bodyHeight - 16} c={c} /> : null}
        {hasPrices ? (
          <div style={col({ flexGrow: 1, minWidth: 0, justifyContent: "center" })}>
            <Prices
              c={c}
              model={model}
              pictures={pictures}
              heading={36}
              noteSize={19}
              stacksCredit
              rowHeight={rowHeight}
              rowGap={gap}
              columns={1}
              width={566}
              nameCap={32}
              priceCap={58}
            />
          </div>
        ) : null}
      </div>
      <Activities model={model} pictures={pictures} plan={activitiesOf(model, ACTIVITY_ROOM.wide, 30, 18)} left={44} bottom={20} c={c} />
      <Domain model={model} size={22} right={44} bottom={20} c={c} />
    </Panel>
  );
}

export function MarketCardLayout({
  model,
  format,
  logo,
  pictures,
  theme = DEFAULT_CARD_THEME,
}: Omit<CardProps, "theme"> & { format: MarketCardFormat; theme?: CardThemeId }): ReactElement {
  if (model.kind === "minimal") return <MinimalCard model={model} logo={logo} pictures={pictures} theme={theme} />;
  return format === "tall" ? (
    <TallCard model={model} logo={logo} pictures={pictures} theme={theme} />
  ) : (
    <WideCard model={model} logo={logo} pictures={pictures} theme={theme} />
  );
}

export async function renderMarketCard(
  model: MarketCardModel,
  format: MarketCardFormat,
  logo: string | null,
  pictures: Map<string, string>,
  fonts: CardFont[],
  theme: CardThemeId = DEFAULT_CARD_THEME,
): Promise<ArrayBuffer> {
  const response = new ImageResponse(
    <MarketCardLayout model={model} format={format} logo={logo} pictures={pictures} theme={theme} />,
    { ...MARKET_CARD_SIZE[model.kind === "minimal" ? "wide" : format], ...(fonts.length > 0 ? { fonts } : {}) },
  );
  return withinDeadline(response.arrayBuffer());
}
