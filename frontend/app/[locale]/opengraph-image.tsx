import { ImageResponse } from "next/og";
import { isLocale, LOCALES } from "@/i18n/locales";

export const alt = "Miracle Parade: Petit Planet wiki and database";
export const size = { width: 1200, height: 630 };
export const contentType = "image/png";

export function generateStaticParams() {
  return LOCALES.map((locale) => ({ locale }));
}

const STARS = [
  [90, 80, 6], [260, 150, 4], [470, 60, 5], [700, 120, 4], [930, 70, 6], [1110, 170, 4],
  [150, 520, 4], [240, 585, 5], [820, 560, 4], [1050, 500, 6], [1140, 380, 4], [60, 300, 5],
] as const;

export default async function Image({ params }: { params: Promise<{ locale: string }> }) {
  const { locale } = await params;
  const japanese = isLocale(locale) && locale === "jpn";
  return new ImageResponse(
    (
      <div
        style={{
          width: "100%",
          height: "100%",
          display: "flex",
          flexDirection: "column",
          alignItems: "center",
          justifyContent: "center",
          background: "linear-gradient(180deg, #151a5e 0%, #2f47ad 100%)",
          color: "#fff8e6",
          fontFamily: "sans-serif",
          position: "relative",
        }}
      >
        {STARS.map(([left, top, r]) => (
          <div
            key={`${left}-${top}`}
            style={{
              position: "absolute",
              left,
              top,
              width: r * 2,
              height: r * 2,
              borderRadius: r,
              background: "#ffe9a8",
              opacity: 0.8,
            }}
          />
        ))}
        <div
          style={{
            display: "flex",
            flexDirection: "column",
            alignItems: "center",
            background: "#fdf6e3",
            color: "#45301f",
            borderRadius: 48,
            padding: "56px 84px",
            boxShadow: "0 14px 0 #1b2270",
          }}
        >
          <div style={{ fontSize: 104, fontWeight: 800, letterSpacing: -2 }}>Miracle Parade</div>
          <div style={{ fontSize: 44, fontWeight: 700, marginTop: 14 }}>
            Petit Planet Wiki &amp; Database
          </div>
          <div
            style={{
              display: "flex",
              marginTop: 30,
              background: "#ffc93c",
              borderRadius: 999,
              padding: "12px 34px",
              fontSize: 30,
              fontWeight: 700,
            }}
          >
            {japanese ? "Neighbors / Creatures / Furniture / Recipes / Guides" : "Neighbors · Creatures · Furniture · Recipes · Guides"}
          </div>
        </div>
        <div style={{ position: "absolute", bottom: 34, fontSize: 24, opacity: 0.85 }}>
          Unofficial fan site · miracleparade.com
        </div>
      </div>
    ),
    size,
  );
}
