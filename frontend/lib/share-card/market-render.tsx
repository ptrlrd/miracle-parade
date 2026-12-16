import type { CSSProperties, ReactElement } from "react";
import { ImageResponse } from "next/og";
import { GLYPH_FAMILIES, HEADING_FONT, TEXT_FONT, type CardFont } from "./fonts";
import { MAX_CARD_FRIENDS, type MarketCardFormat, type MarketCardModel } from "./market";
import { tint } from "./passport-palette";

export const MARKET_CARD_SIZE = {
  wide: { width: 1200, height: 630 },
  tall: { width: 1080, height: 1350 },
} as const;

const GLYPHS = GLYPH_FAMILIES.map((family) => `"${family}"`).join(", ");
const HEADING = `"${HEADING_FONT}", ${GLYPHS}`;
const TEXT = `"${TEXT_FONT}", ${GLYPHS}`;
const CJK_GLYPH = /[ᄀ-ᇿ⺀-鿿ꥠ-꥿가-퟿豈-﫿＀-￯]/u;

export function nameFit(text: string, width: number, largest: number, smallest: number) {
  const units = [...text].reduce((sum, char) => sum + (CJK_GLYPH.test(char) ? 1.02 : 0.58), 0) || 1;
  const single = Math.floor(width / units);
  if (single >= smallest) return { size: Math.min(largest, single), lines: 1 };
  return { size: Math.max(smallest - 4, Math.min(smallest, Math.floor((width * 2) / units))), lines: 2 };
}

const STAR_CODE_GLYPH = 0.66;

export function starCodeSize(code: string, width: number, largest: number, smallest: number, spacing: number) {
  const units = Math.max(1, code.length);
  const fitted = Math.floor((width - spacing * units) / (STAR_CODE_GLYPH * units));
  return Math.max(smallest, Math.min(largest, fitted));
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

type Blob = "blob-light" | "blob-gold" | "blob-blue" | "blob-leaf";

function Backdrop({ width, height }: { width: number; height: number }) {
  const blob = (x: number, y: number, reach: number, from: Blob) =>
    `radial-gradient(circle at ${Math.round(x * 100)}% ${Math.round(y * 100)}%, ${tint(from)} 0%, ${tint(`${from}-clear`)} ${Math.round(reach * 100)}%)`;
  return (
    <div
      style={{
        position: "absolute",
        left: 0,
        top: 0,
        width,
        height,
        backgroundImage: [
          blob(0.18, 0.1, 0.4, "blob-light"),
          blob(0.86, 0.16, 0.36, "blob-blue"),
          blob(0.5, 0.52, 0.34, "blob-gold"),
          blob(0.1, 0.9, 0.4, "blob-leaf"),
          blob(0.92, 0.86, 0.36, "blob-leaf"),
          `linear-gradient(180deg, ${tint("backdrop-sky")} 0%, ${tint("backdrop-mid")} 46%, ${tint("backdrop-ground")} 100%)`,
        ].join(", "),
      }}
    />
  );
}

function StampText({ children, size }: { children: string; size: number }) {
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
        color: tint("gold"),
      }}
    >
      {children}
    </div>
  );
}

function Stamp({ size, top, bottom }: { size: number; top: string; bottom: string }) {
  const small = Math.round(size * 0.092);
  const star = Math.round(size * 0.26);
  return (
    <div
      style={{
        ...row({ alignItems: "center", justifyContent: "center" }),
        width: size,
        height: size,
        borderRadius: size,
        border: `${Math.max(2, Math.round(size * 0.022))}px dashed ${tint("gold")}`,
        transform: "rotate(-9deg)",
      }}
    >
      <div
        style={{
          ...col({ alignItems: "center", justifyContent: "center", gap: Math.round(size * 0.05) }),
          width: size * 0.78,
          height: size * 0.78,
          borderRadius: size,
          border: `1px solid ${tint("gold-soft")}`,
        }}
      >
        <StampText size={small}>{top}</StampText>
        <svg width={star} height={star} viewBox="0 0 24 24">
          <path d="M12 1.8l3 6.6 7.2.8-5.4 4.9 1.5 7.1L12 17.4l-6.3 3.8 1.5-7.1L1.8 9.2 9 8.4z" fill={tint("gold")} />
        </svg>
        <StampText size={small}>{bottom}</StampText>
      </div>
    </div>
  );
}

function Label({ children, size }: { children: string; size: number }) {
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
        color: tint("ink-faint"),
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
}) {
  return (
    <div
      style={{
        ...col({ gap: Math.round(labelSize * 0.35) }),
        paddingBottom: last ? 0 : Math.round(size * 0.28),
        borderBottom: last ? "none" : `1px solid ${tint("rule")}`,
      }}
    >
      <Label size={labelSize}>{label}</Label>
      <div
        style={{
          display: "flex",
          fontFamily: gold ? HEADING : TEXT,
          fontWeight: 800,
          fontSize: size,
          lineHeight: 1.1,
          letterSpacing: spacing ?? 0,
          color: gold ? tint("gold") : tint("ink"),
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

type Corner = "tl" | "tr" | "bl" | "br";

function Bracket({ at, size, inset }: { at: Corner; size: number; inset: number }) {
  const edge = `3px solid ${tint("gold")}`;
  const radius = "10px";
  return (
    <div
      style={{
        position: "absolute",
        width: size,
        height: size,
        ...(at[0] === "t" ? { top: inset } : { bottom: inset }),
        ...(at[1] === "l" ? { left: inset } : { right: inset }),
        borderTop: at[0] === "t" ? edge : "none",
        borderBottom: at[0] === "b" ? edge : "none",
        borderLeft: at[1] === "l" ? edge : "none",
        borderRight: at[1] === "r" ? edge : "none",
        borderTopLeftRadius: at === "tl" ? radius : 0,
        borderTopRightRadius: at === "tr" ? radius : 0,
        borderBottomLeftRadius: at === "bl" ? radius : 0,
        borderBottomRightRadius: at === "br" ? radius : 0,
      }}
    />
  );
}

function PhotoFrame({
  width,
  height,
  model,
  pictures,
  scale,
}: {
  width: number;
  height: number;
  model: MarketCardModel;
  pictures: Map<string, string>;
  scale: number;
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
        backgroundColor: tint("tile-fill"),
      }}
    >
      {photo ? (
        <div style={{ position: "absolute", left: 0, top: 0, display: "flex", width, height }}>
          {/* eslint-disable-next-line @next/next/no-img-element, jsx-a11y/alt-text */}
          <img src={photo} width={width} height={height} style={{ objectFit: "cover" }} />
        </div>
      ) : favorite && portrait ? (
        <div style={{ display: "flex", flexDirection: "column", alignItems: "center", gap: 12 * scale }}>
          <div
            style={{
              display: "flex",
              padding: 5 * scale,
              borderRadius: picture,
              border: `${3 * scale}px solid ${tint("gold")}`,
              backgroundColor: tint("portrait-fill"),
            }}
          >
            <Picture src={portrait} size={picture} round />
          </div>
          <div style={col({ alignItems: "center", gap: 2 * scale })}>
            <Label size={13 * scale}>{model.labels.favorite}</Label>
            <div style={{ display: "flex", fontFamily: HEADING, fontWeight: 800, fontSize: 30 * scale, lineHeight: 1.1, color: tint("ink") }}>
              {favorite.name}
            </div>
          </div>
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
          border: `${Math.max(2, 2.5 * scale)}px ${photo ? "solid" : "dashed"} ${tint("gold-soft")}`,
        }}
      />
      {(["tl", "tr", "bl", "br"] as const).map((at) => (
        <Bracket key={at} at={at} size={34 * scale} inset={16 * scale} />
      ))}
    </div>
  );
}

function PriceRow({
  crop,
  height,
  picture,
  nameCap,
  priceCap,
}: {
  crop: MarketCardModel["crops"][number];
  height: number;
  picture: string | undefined;
  nameCap: number;
  priceCap: number;
}) {
  const chip = height - 10;
  const coin = Math.round(height * 0.4);
  return (
    <div
      style={{
        ...row({ alignItems: "center", gap: height * 0.24 }),
        flexGrow: 1,
        flexBasis: 0,
        minWidth: 0,
        height,
        padding: `0 ${Math.round(height * 0.34)}px 0 5px`,
        borderRadius: height * 0.4,
        backgroundColor: tint("tile-fill"),
        border: `1px solid ${tint("tile-edge")}`,
      }}
    >
      <div
        style={{
          ...row({ alignItems: "center", justifyContent: "center" }),
          width: chip,
          height: chip,
          flexShrink: 0,
          borderRadius: chip * 0.34,
          backgroundColor: tint("chip-fill"),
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
          fontSize: Math.min(Math.round(height * 0.47), nameCap),
          lineHeight: 1.1,
          color: tint("ink"),
          whiteSpace: "nowrap",
          overflow: "hidden",
        }}
      >
        {crop.name}
      </div>
      <div
        style={{
          width: coin,
          height: coin,
          flexShrink: 0,
          borderRadius: coin,
          backgroundColor: tint("coin"),
          border: `${Math.max(2, Math.round(coin * 0.14))}px solid ${tint("coin-edge")}`,
        }}
      />
      <div
        style={{
          display: "flex",
          fontFamily: HEADING,
          fontWeight: 800,
          fontSize: Math.min(Math.round(height * 0.62), priceCap),
          lineHeight: 1.1,
          color: tint("gold"),
        }}
      >
        {crop.price}
      </div>
    </div>
  );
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
}: {
  model: MarketCardModel;
  pictures: Map<string, string>;
  heading: number;
  noteSize: number;
  nameCap: number;
  priceCap: number;
  rowHeight: number;
  rowGap: number;
  columns: 1 | 2;
}) {
  const lines: MarketCardModel["crops"][] = [];
  for (let at = 0; at < model.crops.length; at += columns) lines.push(model.crops.slice(at, at + columns));
  return (
    <div style={col({ gap: rowGap + 2, minWidth: 0 })}>
      <div style={row({ alignItems: "center", justifyContent: "space-between", gap: 12 })}>
        <div style={{ display: "flex", fontFamily: HEADING, fontWeight: 800, fontSize: heading, lineHeight: 1.1, color: tint("ink") }}>
          {model.labels.prices}
        </div>
        <div style={{ display: "flex", fontFamily: TEXT, fontWeight: 700, fontSize: noteSize, lineHeight: 1.1, color: tint("ink-soft") }}>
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
              nameCap={nameCap}
              priceCap={priceCap}
            />
          ))}
          {line.length < columns ? <div style={{ display: "flex", flexGrow: 1, flexBasis: 0 }} /> : null}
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
}: {
  model: MarketCardModel;
  pictures: Map<string, string>;
  heading: number;
  tile: number;
  portrait: number;
  nameSize: number;
  gap: number;
}) {
  return (
    <div style={col({ gap: gap * 0.6 })}>
      <div style={{ display: "flex", fontFamily: HEADING, fontWeight: 800, fontSize: heading, lineHeight: 1.1, color: tint("ink") }}>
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
                backgroundColor: tint("tile-fill"),
                border: `1px solid ${tint("tile-edge")}`,
              }}
            >
              <div
                style={{
                  display: "flex",
                  padding: Math.max(2, portrait * 0.05),
                  borderRadius: portrait,
                  border: `${Math.max(2, Math.round(portrait * 0.045))}px solid ${tint("gold")}`,
                  backgroundColor: tint("portrait-fill"),
                }}
              >
                {src ? <Picture src={src} size={portrait} round /> : <div style={{ display: "flex", width: portrait, height: portrait }} />}
              </div>
              <div
                style={{
                  display: "flex",
                  fontFamily: TEXT,
                  fontWeight: 800,
                  fontSize: nameSize,
                  lineHeight: 1.1,
                  color: tint("ink"),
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
}: {
  model: MarketCardModel;
  logo: string | null;
  kicker: number;
  title: number;
  logoSize: number;
  stamp: number;
  stampTop: number;
  stampRight: number;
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
              color: tint("gold"),
            }}
          >
            {model.kicker}
          </div>
          <div style={{ display: "flex", fontFamily: HEADING, fontWeight: 800, fontSize: title, lineHeight: 1.05, color: tint("ink") }}>
            {model.heading}
          </div>
        </div>
      </div>
      <div style={{ position: "absolute", top: stampTop, right: stampRight, display: "flex" }}>
        <Stamp size={stamp} top={model.stamp.top} bottom={model.stamp.bottom} />
      </div>
    </>
  );
}

function Footer({
  model,
  height,
  disclaimer,
  domain,
}: {
  model: MarketCardModel;
  height: number;
  disclaimer: number;
  domain: number;
}) {
  return (
    <div style={{ ...col({ alignItems: "center", justifyContent: "center", gap: 2 }), height, flexShrink: 0 }}>
      <div style={{ display: "flex", fontFamily: TEXT, fontWeight: 700, fontSize: disclaimer, lineHeight: 1.15, color: tint("ink") }}>
        {model.disclaimer}
      </div>
      <div style={{ display: "flex", fontFamily: TEXT, fontWeight: 800, fontSize: domain, lineHeight: 1.15, color: tint("ink") }}>
        {model.domain}
      </div>
    </div>
  );
}

interface CardProps {
  model: MarketCardModel;
  logo: string | null;
  pictures: Map<string, string>;
}

function WideCard({ model, logo, pictures }: CardProps) {
  const { width, height } = MARKET_CARD_SIZE.wide;
  const identityWidth = 296;
  const name = nameFit(model.player, identityWidth, 54, 34);
  const hasFriends = model.friends.length > 0;
  const bodyHeight = 388;
  const friendsBlock = hasFriends ? 28 + 6 + 92 + 14 : 0;
  const rowsHeight = bodyHeight - 32 - 8 - friendsBlock - 8;
  const count = Math.max(1, model.crops.length);
  const gap = count > 3 ? 6 : 9;
  const rowHeight = Math.min(hasFriends ? 66 : 78, Math.floor((rowsHeight - gap * (count - 1)) / count));
  return (
    <div style={{ ...col(), position: "relative", width, height }}>
      <Backdrop width={width} height={height} />
      <div
        style={{
          position: "relative",
          ...col({ padding: "26px 40px 0" }),
          margin: "20px 26px 0",
          height: 540,
          borderRadius: 40,
          backgroundColor: tint("panel-fill"),
          border: `2px solid ${tint("panel-edge")}`,
        }}
      >
        <Header model={model} logo={logo} kicker={18} title={50} logoSize={66} stamp={102} stampTop={4} stampRight={38} />
        <div style={{ display: "flex", height: 1, marginTop: 14, marginBottom: 16, backgroundColor: tint("rule") }} />
        <div style={row({ gap: 28, height: bodyHeight })}>
          <PhotoFrame width={266} height={372} model={model} pictures={pictures} scale={0.8} />
          <div style={col({ width: identityWidth, flexShrink: 0, gap: 12 })}>
            <Field label={model.labels.name} value={model.player} size={name.size} labelSize={15} gold lines={name.lines} />
            {model.uid ? <Field label={model.labels.uid} value={model.uid} size={34} labelSize={15} spacing={3} /> : null}
            <Field
              label={model.labels.starCode}
              value={model.starCode}
              size={starCodeSize(model.starCode, identityWidth, 34, 14, 3)}
              labelSize={15}
              spacing={3}
            />
            <Field label={model.labels.issued} value={model.issued} size={28} labelSize={15} last />
          </div>
          <div style={{ display: "flex", width: 0, borderLeft: `2px dashed ${tint("rule")}`, marginTop: 4, height: bodyHeight - 16 }} />
          <div style={col({ flexGrow: 1, minWidth: 0, gap: 14 })}>
            <Prices
              model={model}
              pictures={pictures}
              heading={28}
              noteSize={15}
              rowHeight={rowHeight}
              rowGap={gap}
              columns={1}
              nameCap={29}
              priceCap={40}
            />
            {hasFriends ? (
              <Friends model={model} pictures={pictures} heading={26} tile={92} portrait={46} nameSize={19} gap={10} />
            ) : null}
          </div>
        </div>
      </div>
      <Footer model={model} height={70} disclaimer={19} domain={22} />
    </div>
  );
}

function MinimalCard({ model, logo, pictures }: CardProps) {
  const { width, height } = MARKET_CARD_SIZE.wide;
  const bodyHeight = 388;
  const named = model.typedName !== "";
  const codeSize = starCodeSize(model.starCode, 480, 80, 18, 3);
  const name = nameFit(model.typedName, 500, 50, 34);
  const count = Math.max(1, model.crops.length);
  const gap = count > 3 ? 8 : 12;
  const rowsHeight = bodyHeight - 52;
  const rowHeight = Math.min(104, Math.floor((rowsHeight - gap * (count - 1)) / count));
  return (
    <div style={{ ...col(), position: "relative", width, height }}>
      <Backdrop width={width} height={height} />
      <div
        style={{
          position: "relative",
          ...col({ padding: "26px 40px 0" }),
          margin: "20px 26px 0",
          height: 540,
          borderRadius: 40,
          backgroundColor: tint("panel-fill"),
          border: `2px solid ${tint("panel-edge")}`,
        }}
      >
        <Header model={model} logo={logo} kicker={18} title={50} logoSize={66} stamp={102} stampTop={4} stampRight={38} />
        <div style={{ display: "flex", height: 1, marginTop: 14, marginBottom: 16, backgroundColor: tint("rule") }} />
        <div style={row({ gap: 30, height: bodyHeight })}>
          <div style={col({ width: 480, flexShrink: 0, justifyContent: "center", gap: 26 })}>
            {named ? <Field label={model.labels.name} value={model.typedName} size={name.size} labelSize={20} gold lines={name.lines} /> : null}
            <Field label={model.labels.starCode} value={model.starCode} size={codeSize} labelSize={20} spacing={3} nowrap />
            <Field label={model.labels.issued} value={model.issued} size={36} labelSize={20} last />
          </div>
          <div style={{ display: "flex", width: 0, borderLeft: `2px dashed ${tint("rule")}`, marginTop: 4, height: bodyHeight - 16 }} />
          <div style={col({ flexGrow: 1, minWidth: 0, justifyContent: "center" })}>
            <Prices
              model={model}
              pictures={pictures}
              heading={36}
              noteSize={19}
              rowHeight={rowHeight}
              rowGap={gap}
              columns={1}
              nameCap={30}
              priceCap={56}
            />
          </div>
        </div>
      </div>
      <Footer model={model} height={70} disclaimer={19} domain={22} />
    </div>
  );
}

function TallCard({ model, logo, pictures }: CardProps) {
  const { width, height } = MARKET_CARD_SIZE.tall;
  const identityWidth = 520;
  const name = nameFit(model.player, identityWidth, 64, 40);
  const hasFriends = model.friends.length > 0;
  const columns = hasFriends ? 2 : 1;
  const lines = Math.max(1, Math.ceil(model.crops.length / columns));
  const friendsBlock = hasFriends ? 44 + 10 + 196 + 24 : 0;
  const rowsHeight = 1142 - 127 - 410 - 52 - 58 - friendsBlock;
  const gap = hasFriends ? 12 : 18;
  const rowHeight = Math.min(columns === 2 ? 84 : 124, Math.floor((rowsHeight - gap * (lines - 1)) / lines));
  return (
    <div style={{ ...col(), position: "relative", width, height }}>
      <Backdrop width={width} height={height} />
      <div
        style={{
          position: "relative",
          ...col({ padding: "40px 44px 36px" }),
          margin: "28px 30px 0",
          height: 1222,
          flexShrink: 0,
          borderRadius: 52,
          backgroundColor: tint("panel-fill"),
          border: `2px solid ${tint("panel-edge")}`,
        }}
      >
        <Header model={model} logo={logo} kicker={24} title={62} logoSize={78} stamp={100} stampTop={22} stampRight={52} />
        <div style={{ display: "flex", height: 1, marginTop: 22, marginBottom: 26, backgroundColor: tint("rule") }} />
        <div style={row({ gap: 36, height: 410 })}>
          <PhotoFrame width={293} height={410} model={model} pictures={pictures} scale={1.1} />
          <div style={col({ width: identityWidth, justifyContent: "center", gap: 30, flexGrow: 1 })}>
            <Field label={model.labels.name} value={model.player} size={name.size} labelSize={20} gold lines={name.lines} />
            {model.uid ? <Field label={model.labels.uid} value={model.uid} size={46} labelSize={20} spacing={4} /> : null}
            <Field
              label={model.labels.starCode}
              value={model.starCode}
              size={starCodeSize(model.starCode, identityWidth, 46, 18, 4)}
              labelSize={20}
              spacing={4}
            />
            <Field label={model.labels.issued} value={model.issued} size={38} labelSize={20} last />
          </div>
        </div>
        <div style={{ display: "flex", height: 0, marginTop: 26, marginBottom: 24, borderTop: `2px dashed ${tint("rule")}` }} />
        <Prices
          model={model}
          pictures={pictures}
          heading={40}
          noteSize={22}
          rowHeight={rowHeight}
          rowGap={gap}
          columns={columns}
          nameCap={columns === 2 ? 34 : 48}
          priceCap={columns === 2 ? 48 : 64}
        />
        <div style={{ display: "flex", flexGrow: 1 }} />
        {hasFriends ? (
          <Friends model={model} pictures={pictures} heading={40} tile={196} portrait={112} nameSize={30} gap={16} />
        ) : null}
      </div>
      <Footer model={model} height={92} disclaimer={25} domain={30} />
    </div>
  );
}

export function MarketCardLayout({
  model,
  format,
  logo,
  pictures,
}: CardProps & { format: MarketCardFormat }): ReactElement {
  if (model.kind === "minimal") return <MinimalCard model={model} logo={logo} pictures={pictures} />;
  return format === "tall" ? (
    <TallCard model={model} logo={logo} pictures={pictures} />
  ) : (
    <WideCard model={model} logo={logo} pictures={pictures} />
  );
}

export async function renderMarketCard(
  model: MarketCardModel,
  format: MarketCardFormat,
  logo: string | null,
  pictures: Map<string, string>,
  fonts: CardFont[],
): Promise<ArrayBuffer> {
  const response = new ImageResponse(
    <MarketCardLayout model={model} format={format} logo={logo} pictures={pictures} />,
    { ...MARKET_CARD_SIZE[model.kind === "minimal" ? "wide" : format], ...(fonts.length > 0 ? { fonts } : {}) },
  );
  return response.arrayBuffer();
}
