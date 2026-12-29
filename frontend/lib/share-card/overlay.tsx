import type { CSSProperties, ReactElement } from "react";
import { ImageResponse } from "next/og";
import type { Locale } from "@/i18n/locales";
import { SITE_NAME } from "@/lib/seo";
import { TITLE_FONT, TITLE_SCRIPT_FONT, type CardFont } from "./fonts";
import type { LinkCard, MarkSide } from "./link-card";
import { token } from "./palette";
import { withinDeadline } from "./symbols";
import { fitTitle, plainTitle, SCENE_LIMB, type FittedTitle } from "./title-fit";
import { CARD_HEIGHT, CARD_WIDTH } from "./url";

const FAMILY = `"${TITLE_FONT}", "${TITLE_SCRIPT_FONT}"`;
const FULL: CSSProperties = { position: "absolute", left: 0, top: 0, width: CARD_WIDTH, height: CARD_HEIGHT };

function Logo({ src, size }: { src: string | null; size: number }) {
  if (!src) return null;
  // eslint-disable-next-line @next/next/no-img-element, jsx-a11y/alt-text
  return <img src={src} width={size} height={size} />;
}

function PanelMark({ logo }: { logo: string | null }) {
  return (
    <div style={{ position: "absolute", left: 48, bottom: 30, display: "flex", alignItems: "center", gap: 12, fontSize: 36 }}>
      <Logo src={logo} size={68} />
      {SITE_NAME}
    </div>
  );
}

function CornerMark({ logo, side }: { logo: string | null; side: MarkSide }) {
  if (side === "none") return null;
  return (
    <div
      style={{
        position: "absolute",
        top: 28,
        ...(side === "left" ? { left: 36 } : { right: 36 }),
        display: "flex",
        alignItems: "center",
        gap: 12,
        padding: "8px 24px 8px 12px",
        borderRadius: 8,
        backgroundColor: token("ground"),
        fontSize: 36,
      }}
    >
      <Logo src={logo} size={56} />
      {SITE_NAME}
    </div>
  );
}

function Horizon({ top }: { top: number }) {
  const { x, radius } = SCENE_LIMB;
  return (
    <svg width={CARD_WIDTH} height={CARD_HEIGHT} viewBox={`0 0 ${CARD_WIDTH} ${CARD_HEIGHT}`} style={FULL}>
      <circle cx={x} cy={top + radius} r={radius + 6} fill={token("highlight")} />
      <circle cx={x} cy={top + radius} r={radius} fill={token("ground")} />
    </svg>
  );
}

function Title({ fitted }: { fitted: FittedTitle }) {
  return (
    <div style={{ position: "absolute", left: fitted.left, top: fitted.top, display: "flex", flexDirection: "column" }}>
      {fitted.lines.map((line, at) => (
        <div
          key={at}
          style={{
            display: "flex",
            height: fitted.lineHeight,
            fontSize: fitted.size,
            lineHeight: `${fitted.lineHeight}px`,
            whiteSpace: "pre",
          }}
        >
          {line}
        </div>
      ))}
    </div>
  );
}

function HomeName({ logo }: { logo: string | null }) {
  const [first, ...rest] = SITE_NAME.split(" ");
  return (
    <div style={{ ...FULL, height: 200, display: "flex", justifyContent: "center", alignItems: "center", gap: 22 }}>
      <Logo src={logo} size={176} />
      <div style={{ display: "flex", gap: 30, fontSize: 124, letterSpacing: -2.5 }}>
        <div style={{ display: "flex" }}>{first}</div>
        <div style={{ display: "flex", color: token("highlight") }}>{rest.join(" ")}</div>
      </div>
    </div>
  );
}

export function OverlayLayout({
  card,
  locale,
  logo,
  fonts,
}: {
  card: LinkCard;
  locale: Locale;
  logo: string | null;
  fonts: readonly CardFont[];
}): ReactElement {
  const fitted =
    card.layout === "home" ? null : fitTitle(card.layout, plainTitle(card.title), locale, fonts.map((font) => font.data));
  return (
    <div style={{ ...FULL, position: "relative", display: "flex", fontFamily: FAMILY, color: token("ground-ink") }}>
      {card.layout === "home" ? <HomeName logo={logo} /> : null}
      {card.layout === "scene" && fitted ? <Horizon top={fitted.horizon} /> : null}
      {fitted ? <Title fitted={fitted} /> : null}
      {card.layout === "side" ? <PanelMark logo={logo} /> : null}
      {card.layout === "scene" ? <CornerMark logo={logo} side={card.markSide} /> : null}
    </div>
  );
}

export async function renderOverlay(
  card: LinkCard,
  locale: Locale,
  logo: string | null,
  fonts: CardFont[],
): Promise<ArrayBuffer> {
  const response = new ImageResponse(<OverlayLayout card={card} locale={locale} logo={logo} fonts={fonts} />, {
    width: CARD_WIDTH,
    height: CARD_HEIGHT,
    fonts,
  });
  return withinDeadline(response.arrayBuffer());
}
