import type { CSSProperties, ReactElement } from "react";
import { ImageResponse } from "next/og";
import { withinDeadline } from "./symbols";
import { drawnDataUrl, drawnTone } from "./drawn-svg";
import { fitCard } from "./fit";
import { HEADING_FONT, TEXT_FONT, type CardFont } from "./fonts";
import type { CardArt, CardFact, CardModel, CardTone } from "./model";
import { token, type CardToken } from "./palette";
import { CARD_HEIGHT, CARD_WIDTH } from "./url";

export interface CardChrome {
  wordmark: string;
  tagline: string;
  domain: string;
  logo: string | null;
  homeLogo: string | null;
}

const TONES: Record<CardTone, { deep: CardToken; tile: CardToken }> = {
  neighbors: { deep: "neighbors-deep", tile: "tile-pink" },
  gallery: { deep: "gallery-deep", tile: "tile-green" },
  furniture: { deep: "furniture-deep", tile: "tile-plum" },
  clothing: { deep: "clothing-deep", tile: "tile-blue" },
  recipes: { deep: "recipes-deep", tile: "tile-coral" },
  starsea: { deep: "starsea-deep", tile: "tile-blue" },
  currencies: { deep: "currencies-deep", tile: "tile-yellow" },
  shops: { deep: "shops-deep", tile: "tile-pink" },
  items: { deep: "items-deep", tile: "tile-yellow" },
  guides: { deep: "gallery-deep", tile: "tile-yellow" },
  tools: { deep: "starsea-deep", tile: "tile-blue" },
  home: { deep: "neighbors-deep", tile: "tile-blue" },
};

const ART_SIZE = 392;
const LEAF = "52px 52px 52px 16px";
const SPARKS: [x: number, y: number, size: number][] = [
  [1128, 22, 30],
  [1166, 74, 16],
  [22, 14, 18],
  [610, 586, 14],
  [818, 566, 22],
  [70, 600, 12],
];

function sparkPath(size: number): string {
  const r = size / 2;
  const k = r * 0.2;
  return `M${r} 0Q${r + k} ${r - k} ${size} ${r}Q${r + k} ${r + k} ${r} ${size}Q${r - k} ${r + k} 0 ${r}Q${r - k} ${r - k} ${r} 0Z`;
}

function Spark({ x, y, size, color }: { x: number; y: number; size: number; color: string }) {
  return (
    <svg
      width={size}
      height={size}
      viewBox={`0 0 ${size} ${size}`}
      style={{ position: "absolute", left: x, top: y }}
    >
      <path d={sparkPath(size)} fill={color} />
    </svg>
  );
}

function starPath(cx: number, cy: number, outer: number, inner: number): string {
  return `M${Array.from({ length: 10 }, (_, at) => {
    const radius = at % 2 === 0 ? outer : inner;
    const angle = ((at * 36 - 90) * Math.PI) / 180;
    return `${(cx + radius * Math.cos(angle)).toFixed(1)} ${(cy + radius * Math.sin(angle)).toFixed(1)}`;
  }).join("L")}Z`;
}

function Stars({ count }: { count: number }) {
  return (
    <div style={{ display: "flex", marginLeft: 14, gap: 4 }}>
      {Array.from({ length: 5 }, (_, at) => (
        <svg key={at} width={30} height={30} viewBox="0 0 30 30">
          <path
            d={starPath(15, 16, 14, 6.4)}
            fill={at < count ? token("rarity-stellar-tint") : token("panel-edge")}
          />
        </svg>
      ))}
    </div>
  );
}

function ArtTile({
  art,
  tone,
  pictures,
  logo,
}: {
  art: CardArt;
  tone: CardTone;
  pictures: Map<string, string>;
  logo: string | null;
}) {
  const base: CSSProperties = {
    display: "flex",
    flexWrap: "wrap",
    alignItems: "center",
    justifyContent: "center",
    width: ART_SIZE,
    height: ART_SIZE,
    flexShrink: 0,
    borderRadius: LEAF,
    backgroundColor: token(TONES[tone].tile),
    border: `6px solid ${token("paper")}`,
  };
  if (art.kind === "drawn") {
    return (
      <div style={{ ...base, backgroundColor: drawnTone(art.name) }}>
        {/* eslint-disable-next-line @next/next/no-img-element, jsx-a11y/alt-text */}
        <img src={drawnDataUrl(art.name)} width={300} height={300} />
      </div>
    );
  }
  if (art.kind === "pictures") {
    const shown = art.pictures.flatMap((picture) => {
      const data = pictures.get(picture.src);
      return data ? [data] : [];
    });
    const cell = shown.length > 1 ? 168 : 320;
    return (
      <div style={{ ...base, gap: 12, padding: 16 }}>
        {shown.slice(0, 4).map((data, at) => (
          // eslint-disable-next-line @next/next/no-img-element, jsx-a11y/alt-text
          <img key={at} src={data} width={cell} height={cell} style={{ objectFit: "contain" }} />
        ))}
      </div>
    );
  }
  const src = art.kind === "logo" ? logo : pictures.get(art.src);
  if (!src) {
    return (
      <div style={{ ...base, backgroundColor: drawnTone("planet") }}>
        {/* eslint-disable-next-line @next/next/no-img-element, jsx-a11y/alt-text */}
        <img src={drawnDataUrl("planet")} width={300} height={300} />
      </div>
    );
  }
  return (
    <div style={base}>
      {/* eslint-disable-next-line @next/next/no-img-element, jsx-a11y/alt-text */}
      <img src={src} width={336} height={336} style={{ objectFit: "contain" }} />
    </div>
  );
}

function FactRow({ fact, pictures }: { fact: CardFact; pictures: Map<string, string> }) {
  const shown = (fact.pictures ?? []).flatMap((picture) => {
    const data = pictures.get(picture.src);
    return data ? [{ ...picture, data }] : [];
  });
  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 4 }}>
      <div
        style={{
          display: "flex",
          fontFamily: TEXT_FONT,
          fontWeight: 800,
          fontSize: 24,
          color: token("sheet-muted"),
          letterSpacing: 0.5,
        }}
      >
        {fact.label}
      </div>
      {shown.length > 0 ? (
        <div style={{ display: "flex", flexWrap: "wrap", gap: 10 }}>
          {shown.map((picture, at) => (
            <div
              key={at}
              style={{
                display: "flex",
                alignItems: "center",
                gap: 8,
                padding: "4px 18px 4px 4px",
                borderRadius: 999,
                backgroundColor: token("paper"),
                border: `3px solid ${token("line")}`,
                maxWidth: 520,
              }}
            >
              {/* eslint-disable-next-line @next/next/no-img-element, jsx-a11y/alt-text */}
              <img src={picture.data} width={52} height={52} style={{ objectFit: "contain" }} />
              <div
                style={{
                  display: "flex",
                  fontFamily: TEXT_FONT,
                  fontWeight: 800,
                  fontSize: 27,
                  color: token("sheet-ink"),
                }}
              >
                {picture.label}
              </div>
            </div>
          ))}
        </div>
      ) : (
        <div style={{ display: "flex", alignItems: "center" }}>
          <div
            style={{
              display: "flex",
              fontFamily: TEXT_FONT,
              fontWeight: 800,
              fontSize: 34,
              lineHeight: 1.15,
              color: token("sheet-ink"),
              lineClamp: 1,
            }}
          >
            {fact.value}
          </div>
          {fact.stars ? <Stars count={fact.stars} /> : null}
        </div>
      )}
    </div>
  );
}

function Footer({ chrome }: { chrome: CardChrome }) {
  return (
    <div
      style={{
        display: "flex",
        alignItems: "center",
        justifyContent: "space-between",
        height: 112,
        padding: "0 14px 0 4px",
      }}
    >
      <div style={{ display: "flex", alignItems: "center", gap: 14 }}>
        {chrome.logo ? (
          // eslint-disable-next-line @next/next/no-img-element, jsx-a11y/alt-text
          <img src={chrome.logo} width={84} height={84} />
        ) : null}
        <div style={{ display: "flex", flexDirection: "column" }}>
          <div
            style={{
              display: "flex",
              fontFamily: HEADING_FONT,
              fontWeight: 800,
              fontSize: 40,
              lineHeight: 1,
              color: token("ground-ink"),
            }}
          >
            {chrome.wordmark}
          </div>
          <div
            style={{
              display: "flex",
              fontFamily: TEXT_FONT,
              fontWeight: 700,
              fontSize: 24,
              color: token("ground-muted"),
            }}
          >
            {chrome.tagline}
          </div>
        </div>
      </div>
      <div
        style={{
          display: "flex",
          fontFamily: TEXT_FONT,
          fontWeight: 800,
          fontSize: 30,
          color: token("highlight"),
        }}
      >
        {chrome.domain}
      </div>
    </div>
  );
}

export function CardLayout({
  model: full,
  chrome,
  pictures,
}: {
  model: CardModel;
  chrome: CardChrome;
  pictures: Map<string, string>;
}): ReactElement {
  const { model, titleSize, summaryLines } = fitCard(full);
  const tone = TONES[model.tone];
  return (
    <div
      style={{
        display: "flex",
        flexDirection: "column",
        width: CARD_WIDTH,
        height: CARD_HEIGHT,
        padding: "30px 36px 0",
        backgroundImage: `linear-gradient(160deg, ${token("ground-glow")} 0%, ${token("ground-mid")} 48%, ${token("ground")} 100%)`,
        position: "relative",
      }}
    >
      {SPARKS.map(([x, y, size], at) => (
        <Spark key={at} x={x} y={y} size={size} color={at % 2 === 0 ? token("highlight") : token("ground-star")} />
      ))}
      <div
        style={{
          display: "flex",
          alignItems: "center",
          gap: 40,
          height: 488,
          padding: "0 40px 0 34px",
          overflow: "hidden",
          backgroundColor: token("sheet"),
          border: `6px solid ${token("sheet-border")}`,
          borderBottom: `12px solid ${token("panel-edge")}`,
          borderRadius: 44,
        }}
      >
        <ArtTile art={model.art} tone={model.tone} pictures={pictures} logo={chrome.homeLogo} />
        <div style={{ display: "flex", flexDirection: "column", flexGrow: 1, flexShrink: 1, minWidth: 0, gap: 16 }}>
          <div style={{ display: "flex" }}>
            <div
              style={{
                display: "flex",
                fontFamily: TEXT_FONT,
                fontWeight: 800,
                fontSize: 26,
                color: token("snow"),
                backgroundColor: token(tone.deep),
                padding: "4px 20px 6px",
                borderRadius: 999,
              }}
            >
              {model.eyebrow}
            </div>
          </div>
          <div
            style={{
              display: "flex",
              fontFamily: HEADING_FONT,
              fontWeight: 800,
              fontSize: titleSize,
              lineHeight: 1.04,
              color: token("sheet-ink"),
              lineClamp: 2,
            }}
          >
            {model.title}
          </div>
          {model.facts.length > 0 ? (
            <div style={{ display: "flex", flexDirection: "column", gap: 14, marginTop: 4 }}>
              {model.facts.map((fact, at) => (
                <FactRow key={at} fact={fact} pictures={pictures} />
              ))}
            </div>
          ) : null}
          {model.summary ? (
            <div
              style={{
                display: "flex",
                fontFamily: TEXT_FONT,
                fontWeight: 700,
                fontSize: 31,
                lineHeight: 1.3,
                color: token("sheet-muted"),
                lineClamp: summaryLines,
              }}
            >
              {model.summary}
            </div>
          ) : null}
        </div>
      </div>
      <Footer chrome={chrome} />
    </div>
  );
}

export async function renderCard(
  model: CardModel,
  chrome: CardChrome,
  pictures: Map<string, string>,
  fonts: CardFont[],
): Promise<ArrayBuffer> {
  const response = new ImageResponse(<CardLayout model={model} chrome={chrome} pictures={pictures} />, {
    width: CARD_WIDTH,
    height: CARD_HEIGHT,
    ...(fonts.length > 0 ? { fonts } : {}),
  });
  return withinDeadline(response.arrayBuffer());
}
