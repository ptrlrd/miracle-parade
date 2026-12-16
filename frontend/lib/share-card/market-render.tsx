import type { ReactElement } from "react";
import { ImageResponse } from "next/og";
import { HEADING_FONT, TEXT_FONT, type CardFont } from "./fonts";
import type { MarketCardModel } from "./market";
import { token } from "./palette";
import { CARD_HEIGHT, CARD_WIDTH } from "./url";

const PAGE = { display: "flex" } as const;

const STAR_CODE_WIDTH = 480;
const STAR_CODE_SPACING = 3;
const STAR_CODE_CHAR = 0.6;

export function starCodeSize(code: string): number {
  const room = STAR_CODE_WIDTH - STAR_CODE_SPACING * code.length;
  return Math.max(28, Math.min(84, Math.floor(room / (STAR_CODE_CHAR * Math.max(1, code.length)))));
}

function Label({ children }: { children: string }) {
  return (
    <div
      style={{
        ...PAGE,
        fontFamily: TEXT_FONT,
        fontWeight: 800,
        fontSize: 22,
        letterSpacing: 2,
        textTransform: "uppercase",
        color: token("sheet-muted"),
      }}
    >
      {children}
    </div>
  );
}

function Field({ label, children, size }: { label: string; children: string; size: number }) {
  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 2, borderBottom: `3px solid ${token("line")}`, paddingBottom: 6 }}>
      <Label>{label}</Label>
      <div
        style={{
          ...PAGE,
          fontFamily: HEADING_FONT,
          fontWeight: 800,
          fontSize: size,
          lineHeight: 1.05,
          color: token("sheet-ink"),
        }}
      >
        {children}
      </div>
    </div>
  );
}

export function MarketCardLayout({
  model,
  logo,
  pictures,
}: {
  model: MarketCardModel;
  logo: string | null;
  pictures: Map<string, string>;
}): ReactElement {
  return (
    <div
      style={{
        display: "flex",
        flexDirection: "column",
        width: CARD_WIDTH,
        height: CARD_HEIGHT,
        padding: "28px 36px 24px",
        backgroundImage: `linear-gradient(160deg, ${token("ground-glow")} 0%, ${token("ground-mid")} 48%, ${token("ground")} 100%)`,
      }}
    >
      <div
        style={{
          display: "flex",
          flexDirection: "column",
          flexGrow: 1,
          overflow: "hidden",
          backgroundColor: token("sheet"),
          border: `6px solid ${token("sheet-border")}`,
          borderBottom: `12px solid ${token("panel-edge")}`,
          borderRadius: 36,
        }}
      >
        <div
          style={{
            display: "flex",
            alignItems: "center",
            justifyContent: "space-between",
            height: 78,
            padding: "0 32px",
            backgroundColor: token("ground-low"),
          }}
        >
          <div
            style={{
              ...PAGE,
              fontFamily: HEADING_FONT,
              fontWeight: 800,
              fontSize: 38,
              color: token("ground-ink"),
            }}
          >
            {`Miracle Parade · ${model.header}`}
          </div>
          <div style={{ ...PAGE, fontFamily: TEXT_FONT, fontWeight: 800, fontSize: 28, color: token("highlight") }}>
            {model.domain}
          </div>
        </div>
        <div style={{ display: "flex", flexGrow: 1, gap: 30, padding: "20px 32px 0" }}>
          <div style={{ display: "flex", flexDirection: "column", width: 540, gap: 14 }}>
            <div style={{ display: "flex", gap: 22 }}>
              <div
                style={{
                  display: "flex",
                  alignItems: "center",
                  justifyContent: "center",
                  width: 150,
                  height: 170,
                  flexShrink: 0,
                  borderRadius: 18,
                  backgroundColor: token("panel"),
                  border: `4px solid ${token("line")}`,
                }}
              >
                {logo ? (
                  // eslint-disable-next-line @next/next/no-img-element, jsx-a11y/alt-text
                  <img src={logo} width={120} height={120} style={{ objectFit: "contain" }} />
                ) : null}
              </div>
              <div style={{ display: "flex", flexDirection: "column", flexGrow: 1, minWidth: 0, gap: 12 }}>
                <Field label={model.labels.player} size={model.player.length > 16 ? 38 : 48}>
                  {model.player}
                </Field>
                <Field label={model.labels.server} size={42}>
                  {model.server}
                </Field>
              </div>
            </div>
            <div
              style={{
                display: "flex",
                flexDirection: "column",
                gap: 2,
                padding: "10px 20px 14px",
                borderRadius: 20,
                backgroundColor: token("paper"),
                border: `4px solid ${token("sheet-ink")}`,
              }}
            >
              <Label>{model.labels.starCode}</Label>
              <div
                style={{
                  ...PAGE,
                  fontFamily: HEADING_FONT,
                  fontWeight: 800,
                  fontSize: starCodeSize(model.starCode),
                  lineHeight: 1,
                  letterSpacing: 3,
                  color: token("sheet-ink"),
                }}
              >
                {model.starCode}
              </div>
            </div>
            <div style={{ display: "flex", flexDirection: "column", fontFamily: TEXT_FONT, fontWeight: 800, fontSize: 24, color: token("sheet-muted"), gap: 2 }}>
              <div style={PAGE}>{model.issued}</div>
              <div style={PAGE}>{model.changes}</div>
            </div>
          </div>
          <div style={{ display: "flex", flexDirection: "column", flexGrow: 1, minWidth: 0, gap: 10 }}>
            <Label>{model.labels.stamps}</Label>
            {model.crops.map((crop, at) => {
              const picture = crop.icon ? pictures.get(crop.icon) : undefined;
              return (
                <div
                  key={at}
                  style={{
                    display: "flex",
                    alignItems: "center",
                    gap: 14,
                    padding: "6px 20px 6px 8px",
                    borderRadius: 999,
                    backgroundColor: token("paper"),
                    border: `4px solid ${token("line")}`,
                  }}
                >
                  <div style={{ display: "flex", width: 68, height: 68, flexShrink: 0, alignItems: "center", justifyContent: "center" }}>
                    {picture ? (
                      // eslint-disable-next-line @next/next/no-img-element, jsx-a11y/alt-text
                      <img src={picture} width={68} height={68} style={{ objectFit: "contain" }} />
                    ) : null}
                  </div>
                  <div style={{ ...PAGE, flexGrow: 1, fontFamily: TEXT_FONT, fontWeight: 800, fontSize: 34, color: token("sheet-ink") }}>
                    {crop.name}
                  </div>
                  <div style={{ ...PAGE, fontFamily: HEADING_FONT, fontWeight: 800, fontSize: 48, color: token("sheet-ink") }}>
                    {crop.price}
                  </div>
                </div>
              );
            })}
            {model.goods.length > 0 ? (
              <div style={{ display: "flex", flexDirection: "column", gap: 6, marginTop: 4 }}>
                <Label>{model.labels.goods}</Label>
                <div style={{ display: "flex", flexWrap: "wrap", gap: 8 }}>
                  {model.goods.map((good, at) => (
                    <div
                      key={at}
                      style={{
                        display: "flex",
                        gap: 10,
                        padding: "2px 16px 4px",
                        borderRadius: 999,
                        backgroundColor: token("chip"),
                        border: `3px solid ${token("line")}`,
                        fontFamily: TEXT_FONT,
                        fontWeight: 800,
                        fontSize: 24,
                        color: token("sheet-ink"),
                      }}
                    >
                      <div style={PAGE}>{good.name}</div>
                      {good.price ? <div style={{ ...PAGE, color: token("sheet-muted") }}>{good.price}</div> : null}
                    </div>
                  ))}
                </div>
              </div>
            ) : null}
          </div>
        </div>
      </div>
    </div>
  );
}

export async function renderMarketCard(
  model: MarketCardModel,
  logo: string | null,
  pictures: Map<string, string>,
  fonts: CardFont[],
): Promise<ArrayBuffer> {
  const response = new ImageResponse(<MarketCardLayout model={model} logo={logo} pictures={pictures} />, {
    width: CARD_WIDTH,
    height: CARD_HEIGHT,
    ...(fonts.length > 0 ? { fonts } : {}),
  });
  return response.arrayBuffer();
}
