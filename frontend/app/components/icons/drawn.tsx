import type { ReactNode } from "react";

export type DrawnTone = "mustard" | "olive" | "sage" | "moss" | "slate" | "tan" | "lilac" | "rose";

function spark(x: number, y: number, r: number, className = "y") {
  const k = r * 0.2;
  const d = [
    `M${x} ${y - r}`,
    `Q${x + k} ${y - k} ${x + r} ${y}`,
    `Q${x + k} ${y + k} ${x} ${y + r}`,
    `Q${x - k} ${y + k} ${x - r} ${y}`,
    `Q${x - k} ${y - k} ${x} ${y - r}Z`,
  ].join("");
  return <path className={className} d={d} />;
}

function star(x: number, y: number, outer: number, inner: number) {
  const points = Array.from({ length: 10 }, (_, at) => {
    const radius = at % 2 === 0 ? outer : inner;
    const angle = ((at * 36 - 90) * Math.PI) / 180;
    return `${(x + radius * Math.cos(angle)).toFixed(2)} ${(y + radius * Math.sin(angle)).toFixed(2)}`;
  });
  return `M${points.join("L")}Z`;
}

const WAVE = "M4 40c3-2.4 6-2.4 9 0s6 2.4 9 0 6-2.4 9 0 6 2.4 9 0 3.3-1.8 4-1.6V45H4z";

export const DRAWN = {
  checklist: {
    tone: "sage",
    art: (
      <>
        <rect className="o" x="10" y="6" width="28" height="37" rx="4.5" />
        <rect className="w" x="14" y="10.5" width="20" height="28" rx="2.5" />
        <rect className="y" x="18" y="3.5" width="12" height="7" rx="3" />
        <circle className="g" cx="19" cy="17.5" r="2.6" />
        <circle className="g" cx="19" cy="25" r="2.6" />
        <circle className="w" cx="19" cy="32.5" r="2.6" />
        <path d="M24.5 17.5h5.5M24.5 25h5.5M24.5 32.5h3.5" />
        {spark(39, 36, 5)}
      </>
    ),
  },
  fish: {
    tone: "slate",
    art: (
      <>
        <path className="u" d={WAVE} />
        <g transform="rotate(-16 24 22)">
          <path
            className="c"
            d="M8 23c4-7 13-10 21-6 2 1 4 2.5 5.5 4.5L41 16c-1.3 5-1.3 10 0 15l-6.5-5.5c-1.5 2-3.5 3.5-5.5 4.5-8 4-17 1-21-7z"
          />
          <path className="w x" d="M10.5 25.5c5 3 12 3.5 18.5 1-1.5 2.2-3 3.3-5 4-6 1.6-10.5-.5-13.5-5z" />
          <path className="y" d="M18 17.5c2-4 6-5.5 9.5-4.5L26 18z" />
          <path d="M19 19.5c1.2 2.5 1.2 5 0 7.5" />
          <circle className="k" cx="13.5" cy="21.5" r="1.6" />
        </g>
        <circle className="s" cx="38" cy="34" r="1.8" />
        <circle className="s" cx="9" cy="33" r="1.5" />
        {spark(40, 8, 3.5)}
      </>
    ),
  },
  trophy: {
    tone: "mustard",
    art: (
      <>
        <path d="M14 11H9.5c0 5 2 8 5.5 9M34 11h4.5c0 5-2 8-5.5 9" />
        <path className="m" d="M21 27h6l1.5 7.5h-9z" />
        <rect className="o" x="13.5" y="34" width="21" height="7.5" rx="2.5" />
        <path className="y" d="M14 7h20v9c0 7-4.5 12-10 12S14 23 14 16z" />
        <path className="i x" d="M17 10h2.5v6c0 2 .8 3.8 1.8 5-2.6-.8-4.3-3-4.3-6z" />
        <path className="w" d="M21 17c2-2.4 5.2-2.8 7.6-.6l2-1.6v4.4l-2-1.6c-2.4 2.2-5.6 1.8-7.6-.6z" />
        {spark(40, 6, 4)}
        {spark(8, 30, 3)}
      </>
    ),
  },
  finder: {
    tone: "tan",
    art: (
      <>
        <rect className="d" x="5" y="21" width="26" height="20" rx="3" />
        <path d="M5 31h26M14 21v20" />
        <path className="o" d="M4 17a2.5 2.5 0 0 1 2.5-2.5h23A2.5 2.5 0 0 1 32 17v4.5H4z" />
        <rect className="o" x="35.5" y="30" width="5.5" height="13" rx="2.75" transform="rotate(-45 38.25 36.5)" />
        <circle className="s" cx="31" cy="26" r="9" />
        <path className="ws" d="M26 24.5a5.5 5.5 0 0 1 4-4.2" />
      </>
    ),
  },
  coins: {
    tone: "moss",
    art: (
      <>
        <circle className="m" cx="32" cy="22" r="11" />
        <circle className="y" cx="32" cy="22" r="7.5" />
        {spark(32, 22, 4.5, "w")}
        <path className="m" d="M5 35.5V39c0 2.2 4.5 4 10 4s10-1.8 10-4v-3.5" />
        <ellipse className="y" cx="15" cy="35.5" rx="10" ry="4" />
        <path className="m" d="M5 29.5V33c0 2.2 4.5 4 10 4s10-1.8 10-4v-3.5" />
        <ellipse className="y" cx="15" cy="29.5" rx="10" ry="4" />
        <path className="m" d="M5 23.5V27c0 2.2 4.5 4 10 4s10-1.8 10-4v-3.5" />
        <ellipse className="y" cx="15" cy="23.5" rx="10" ry="4" />
        {spark(42, 40, 3.5)}
      </>
    ),
  },
  hammer: {
    tone: "olive",
    art: (
      <>
        <rect className="d" x="19" y="35" width="25" height="7" rx="2.5" />
        <path d="M31 35v-4" />
        <path className="t" d="M28.5 31h5" />
        <g transform="rotate(35 24 24)">
          <rect className="o" x="21" y="15" width="6" height="27" rx="3" />
          <rect className="t" x="12.5" y="6.5" width="23" height="10" rx="3" />
        </g>
        {spark(8, 12, 3.5)}
      </>
    ),
  },
  flower: {
    tone: "moss",
    art: (
      <>
        <path className="o" d="M8 44c2-4 7.5-5.5 16-5.5S38 40 40 44z" />
        <path d="M19 40c0-7 .5-12 2-17M30 40c0-6-.5-9.5-2-13" />
        <path className="g" d="M19.5 34c-5-.5-8-3.5-8.5-8 5 0 8 3 8.5 8z" />
        <path className="g" d="M29.5 35c4-1 7-3.5 7-7-4 0-7 3-7 7z" />
        <circle className="y" cx="30" cy="20.5" r="3.6" />
        <circle className="y" cx="34.3" cy="23.6" r="3.6" />
        <circle className="y" cx="32.6" cy="28.6" r="3.6" />
        <circle className="y" cx="27.4" cy="28.6" r="3.6" />
        <circle className="y" cx="25.7" cy="23.6" r="3.6" />
        <circle className="m" cx="30" cy="25" r="2.4" />
        <circle className="r" cx="20" cy="10.5" r="4.6" />
        <circle className="r" cx="25.7" cy="14.6" r="4.6" />
        <circle className="r" cx="23.5" cy="21.4" r="4.6" />
        <circle className="r" cx="16.5" cy="21.4" r="4.6" />
        <circle className="r" cx="14.3" cy="14.6" r="4.6" />
        <circle className="y" cx="20" cy="16.5" r="3.2" />
        {spark(40, 9, 3.5)}
      </>
    ),
  },
  gift: {
    tone: "mustard",
    art: (
      <>
        <rect className="r" x="8" y="20" width="32" height="21" rx="3" />
        <rect className="r" x="6" y="14" width="36" height="8" rx="3" />
        <path className="h x" d="M9.2 23.2h29.6v2.6H9.2z" />
        <path className="w" d="M21 14h6v27h-6z" />
        <path className="y" d="M24 14c-4-6-11-7-11-2 0 3 5 3 11 2z" />
        <path className="y" d="M24 14c4-6 11-7 11-2 0 3-5 3-11 2z" />
        <circle className="y" cx="24" cy="14" r="2.5" />
        {spark(41, 7, 4)}
      </>
    ),
  },
  hourglass: {
    tone: "lilac",
    art: (
      <>
        <path className="w x" d="M14 11h20c0 8-6 10-6 13s6 5 6 13H14c0-8 6-10 6-13s-6-5-6-13z" />
        <path className="y x" d="M17.5 15h13c-1 3-4 5-6.5 6.5-2.5-1.5-5.5-3.5-6.5-6.5z" />
        <path className="y x" d="M24 30c-4 1-7.5 3-8 7h16c-.5-4-4-6-8-7z" />
        <path d="M24 23.5v6" />
        <path d="M14 11h20c0 8-6 10-6 13s6 5 6 13H14c0-8 6-10 6-13s-6-5-6-13z" />
        <rect className="o" x="10" y="5" width="28" height="6" rx="3" />
        <rect className="o" x="10" y="37" width="28" height="6" rx="3" />
        {spark(41, 22, 4)}
      </>
    ),
  },
  friend: {
    tone: "tan",
    art: (
      <>
        <rect className="w" x="7" y="8" width="28" height="31" rx="4" />
        <path className="s" d="M12.5 35c1-5 4.5-7.5 8.5-7.5s7.5 2.5 8.5 7.5z" />
        <circle className="d" cx="21" cy="20.5" r="6.5" />
        <circle className="k" cx="18.8" cy="20" r="1.1" />
        <circle className="k" cx="23.2" cy="20" r="1.1" />
        <path d="M19.5 23.3q1.5 1.3 3 0" />
        <circle className="e" cx="21" cy="8" r="2.6" />
        <circle className="g" cx="35.5" cy="34.5" r="7.5" />
        <path className="ws wide-ish" d="M35.5 31v7M32 34.5h7" />
      </>
    ),
  },
  blueprint: {
    tone: "mustard",
    art: (
      <>
        <rect className="s" x="10" y="7" width="31" height="34" rx="2.5" />
        <path className="ws thin" d="M18 13v22M26 13v22M34 13v22M15 19h22M15 27h22" />
        <path className="ws" d="M19.5 34v-7.5l7-6 7 6V34z" />
        <rect className="u" x="5" y="5" width="9" height="38" rx="4.5" />
        <path className="i x" d="M7.5 9h2v30h-2z" />
        {spark(42, 7, 4)}
      </>
    ),
  },
  megaphone: {
    tone: "sage",
    art: (
      <>
        <path className="o" d="M14 29.5l2 9h5.5l-2-9z" />
        <path className="c" d="M10 18.5h6l16-9v29l-16-9h-6a3 3 0 0 1-3-3v-5a3 3 0 0 1 3-3z" />
        <ellipse className="y" cx="32" cy="24" rx="3.5" ry="14.5" />
        <path d="M39 18c2 3.5 2 8.5 0 12M43 13.5c3.5 6 3.5 15 0 21" />
      </>
    ),
  },
  trade: {
    tone: "olive",
    art: (
      <>
        <rect className="d" x="4" y="22" width="17" height="15" rx="2.5" />
        <path className="y" d="M10.5 22h4v15h-4z" />
        <rect className="r" x="27" y="22" width="17" height="15" rx="2.5" />
        <path className="w" d="M33.5 22h4v15h-4z" />
        <path d="M11 17c4-6.5 16-8 23.5-2" />
        <path d="M30 11.5l4.5 3.5-5.5 2" />
        <path d="M37 42c-5 3.5-17 4-24.5-.5" />
        <path d="M18 38.5l-5.5 3 5 2.5" />
      </>
    ),
  },
  question: {
    tone: "tan",
    art: (
      <>
        <path className="l" d="M7 11a5 5 0 0 1 5-5h22a5 5 0 0 1 5 5v15a5 5 0 0 1-5 5H21l-8 7v-7h-1a5 5 0 0 1-5-5z" />
        <path className="ws wide-ish" d="M19 14c0-2.5 2-4 4.2-4s4.3 1.5 4.3 4c0 3.5-4.5 3.5-4.5 7" />
        <circle className="w x" cx="23" cy="25.5" r="1.9" />
        <path className="y" d="M31 35a3 3 0 0 1 3-3h7a3 3 0 0 1 3 3v3.5a3 3 0 0 1-3 3h-.5V45l-4-3.5H34a3 3 0 0 1-3-3z" />
        <circle className="k" cx="34.8" cy="36.8" r="1" />
        <circle className="k" cx="37.5" cy="36.8" r="1" />
        <circle className="k" cx="40.2" cy="36.8" r="1" />
      </>
    ),
  },
  boat: {
    tone: "slate",
    art: (
      <>
        <path d="M24 31V6" />
        <path className="c" d="M24 6l6.5 2.5L24 11z" />
        <path className="w" d="M26 10c7 4 11 11 11 18H26z" />
        <path className="y" d="M22 14c-5 3-9 8-10 14h10z" />
        <path className="o" d="M6 30.5h36l-4 8a3 3 0 0 1-2.7 1.7H12.7A3 3 0 0 1 10 38.5z" />
        <path className="u" d={WAVE} />
        {spark(41, 9, 4)}
        {spark(8, 13, 2.5)}
      </>
    ),
  },
  heart: {
    tone: "mustard",
    art: (
      <>
        <path
          className="r"
          d="M23 39C13 32 6 26.5 6 18.5c0-5 4-9 8.5-9 3.5 0 6.5 2 8.5 5 2-3 5-5 8.5-5C36 9.5 40 13.5 40 18.5c0 8-7 13.5-17 20.5z"
        />
        <path className="ws" d="M11 17.5c.5-2.5 2.5-4 4.5-4" />
        <rect className="w" x="29" y="27" width="15" height="15" rx="3" />
        <path className="c" d="M29 30a3 3 0 0 1 3-3h9a3 3 0 0 1 3 3v2.5H29z" />
        <path d="M32.5 37l2.2 2.2 3.8-4" />
      </>
    ),
  },
  wish: {
    tone: "lilac",
    art: (
      <>
        <path d="M19.5 30L7.5 40M23.5 32.5l-7 8.5M16.5 24.5L5.5 29" />
        <path className="y" d={star(30, 18, 13, 6.2)} />
        <circle className="k" cx="27.5" cy="18" r="1.2" />
        <circle className="k" cx="32.5" cy="18" r="1.2" />
        <path d="M28.5 21.3q1.5 1.2 3 0" />
        {spark(9, 11, 3)}
        {spark(42, 37, 3.5, "w")}
      </>
    ),
  },
  tree: {
    tone: "tan",
    art: (
      <>
        <path className="n" d="M8 43c3-3 8.5-4.5 16-4.5S37 40 40 43z" />
        <path className="o" d="M20.5 29h7l1.5 11.5H19z" />
        <path
          className="g"
          d="M12 27a7 7 0 0 1 2.5-12.5 9.5 9.5 0 0 1 18-1.5 7 7 0 0 1 4 13 6 6 0 0 1-5.5 7H17a6 6 0 0 1-5-6z"
        />
        <circle className="y" cx="18" cy="22" r="2.3" />
        <circle className="y" cx="27.5" cy="17.5" r="2.3" />
        <circle className="y" cx="31" cy="26" r="2.3" />
        {spark(41, 8, 3.5)}
      </>
    ),
  },
  pot: {
    tone: "olive",
    art: (
      <>
        <path d="M33 12c-1.8-2.2 1.8-3.6 0-6.5M38.5 13c-1.8-2.2 1.8-3.6 0-6.5" />
        <rect className="o" x="3" y="22.5" width="7" height="4.5" rx="2.2" />
        <rect className="o" x="38" y="22.5" width="7" height="4.5" rx="2.2" />
        <path className="e" d="M9 20h30v12a8 8 0 0 1-8 8H17a8 8 0 0 1-8-8z" />
        <path className="ws" d="M14 25.5v5" />
        <path className="c" d="M10 20.5a14 6.5 0 0 1 28 0z" />
        <rect className="o" x="21" y="10.5" width="6" height="4.5" rx="2" />
      </>
    ),
  },
  mannequin: {
    tone: "slate",
    art: (
      <>
        <path d="M24 10V7a2.5 2.5 0 1 1 2.5 2.5" />
        <path d="M24 10L12 15.5h24z" />
        <path className="l" d="M18.5 14h11l2 3 5.5 3-3 5.5-3.5-1.5 4.5 16H12l4.5-16-3.5 1.5-3-5.5 5.5-3z" />
        <path className="y" d="M16 25.5h16v3.5H16z" />
        <path d="M21 14c.5 2.5 1.5 3.5 3 3.5s2.5-1 3-3.5" />
        {spark(24, 35, 3.5, "w")}
        {spark(41, 8, 3.5)}
      </>
    ),
  },
  cottage: {
    tone: "sage",
    art: (
      <>
        <rect className="w" x="8" y="20" width="25" height="21" rx="2" />
        <path className="c" d="M4.5 21.5L20.5 7.5l16 14a2 2 0 0 1-1.3 3.5H5.8a2 2 0 0 1-1.3-3.5z" />
        <circle className="w" cx="20.5" cy="17" r="2.6" />
        <path className="o" d="M16.5 41v-8a4 4 0 0 1 8 0v8z" />
        <g transform="rotate(28 38 30)">
          <rect className="r" x="35" y="11" width="6" height="4.5" rx="1.5" />
          <rect className="y" x="35" y="15" width="6" height="21" rx="1" />
          <path className="d" d="M35 36h6l-3 6.5z" />
        </g>
      </>
    ),
  },
  ticket: {
    tone: "rose",
    art: (
      <g transform="rotate(-8 24 24)">
        <path
          className="y"
          d="M6 15a3 3 0 0 1 3-3h30a3 3 0 0 1 3 3v5a4.5 4.5 0 0 0 0 9v5a3 3 0 0 1-3 3H9a3 3 0 0 1-3-3v-5a4.5 4.5 0 0 0 0-9z"
        />
        <path d="M31 14.5v3.5M31 22.5v4M31 31v3.5" />
        {spark(18.5, 24.5, 6.5, "c")}
      </g>
    ),
  },
  planet: {
    tone: "slate",
    art: (
      <>
        <ellipse className="ys wide" cx="24" cy="27" rx="19" ry="5.5" transform="rotate(-15 24 27)" />
        <ellipse className="ys" cx="24" cy="27" rx="19" ry="5.5" transform="rotate(-15 24 27)" />
        <circle className="g" cx="24" cy="25" r="13" />
        <path className="n x" d="M13.5 23c2.5-2 6-1 7 1s-1 5-4 5-4-3-3-6z" />
        <path className="n x" d="M27 15c3 0 6 2 6 4s-3 2-5 1-3-5-1-5z" />
        <path className="ys wide" d="M5.65 31.92A19 5.5 -15 0 0 42.35 22.08" />
        <path className="ys" d="M5.65 31.92A19 5.5 -15 0 0 42.35 22.08" />
        <rect className="w" x="21" y="8" width="6" height="5" />
        <path className="c" d="M19.8 9l4.2-4 4.2 4z" />
        {spark(41, 8, 3.5)}
      </>
    ),
  },
  museum: {
    tone: "sage",
    art: (
      <>
        <rect className="t" x="4" y="40" width="40" height="4" rx="1.5" />
        <rect className="o" x="6" y="35" width="36" height="5" rx="1.5" />
        <path className="w" d="M10 21h4.5v14H10zM18 21h4.5v14H18zM25.5 21H30v14h-4.5zM33.5 21H38v14h-4.5z" />
        <rect className="w" x="7" y="17" width="34" height="4.5" rx="1" />
        <path className="d" d="M5.5 17L24 6.5 42.5 17z" />
        {spark(24, 12.5, 3)}
      </>
    ),
  },
  sprout: {
    tone: "mustard",
    art: (
      <>
        <path className="o" d="M6 42c2-6 9-9 18-9s16 3 18 9z" />
        <path d="M24 34V20" />
        <path className="g" d="M24 22c-1-7-7-11-15-10 0 7 6 11 15 10z" />
        <path className="g" d="M24 20c1-6 6-10 13-9 0 6-5 10-13 9z" />
        <path className="s" d="M39 21c2 3 3 4.5 3 6a3 3 0 0 1-6 0c0-1.5 1-3 3-6z" />
        {spark(9, 29, 3)}
      </>
    ),
  },
  weather: {
    tone: "slate",
    art: (
      <>
        <path d="M18 3.5v3M5 17H2.5M8.5 7.5l2 2M27.5 7.5l-2 2M8.5 26.5l2-2" />
        <circle className="y" cx="18" cy="17" r="8" />
        <path className="w" d="M14.5 39a7 7 0 0 1 .5-13.5 10 10 0 0 1 19-2A7.5 7.5 0 0 1 36 39z" />
        {spark(41, 9, 3)}
      </>
    ),
  },
  music: {
    tone: "mustard",
    art: (
      <>
        <path d="M20.5 34V13M37.5 29V8" />
        <path className="y" d="M20.5 13l17-5v6.5l-17 5z" />
        <ellipse className="l" cx="15.5" cy="35" rx="5.5" ry="4.2" transform="rotate(-20 15.5 35)" />
        <ellipse className="l" cx="32.5" cy="30" rx="5.5" ry="4.2" transform="rotate(-20 32.5 30)" />
        {spark(8, 12, 3.5)}
        {spark(42, 41, 3, "w")}
      </>
    ),
  },
  medal: {
    tone: "olive",
    art: (
      <>
        <path className="u" d="M14 5h7.5l5.5 14h-7.5z" />
        <path className="c" d="M34 5h-7.5L21 19h7.5z" />
        <circle className="m" cx="24" cy="29" r="12" />
        <circle className="y" cx="24" cy="29" r="8" />
        <path className="w" d={star(24, 29, 5.2, 2.4)} />
        {spark(41, 39, 3.5)}
      </>
    ),
  },
  book: {
    tone: "rose",
    art: (
      <>
        <path className="o" d="M5 15v26c6.5-1.6 13-1 19 2 6-3 12.5-3.6 19-2V15" />
        <path className="w" d="M24 13c-5-3.5-11-4-17-2.5v27c6-1.5 12-1 17 2.5z" />
        <path className="w" d="M24 13c5-3.5 11-4 17-2.5v27c-6-1.5-12-1-17 2.5z" />
        <path d="M11 18.5c3.5-.6 6.5-.3 9 1M11 24.5c3.5-.6 6.5-.3 9 1M11 30.5c2.5-.4 4.5-.3 6.5.4M28 19.5c2.5-1.3 5.5-1.6 9-1M28 25.5c2.5-1.3 5.5-1.6 9-1" />
        <path className="g" d="M33.5 9.5c3.5-3 8-3.2 10.5-.5-1 4.2-5.4 6.2-9.6 5.2-.6-1.6-1-3.2-.9-4.7z" />
        <path d="M35 13.5c1.8-1.6 3.8-2.6 6-3" />
        {spark(8, 6, 3.5)}
      </>
    ),
  },
  code: {
    tone: "olive",
    art: (
      <>
        <rect className="w" x="5" y="8" width="38" height="31" rx="5" />
        <path className="u" d="M5 13a5 5 0 0 1 5-5h28a5 5 0 0 1 5 5v3H5z" />
        <circle className="k" cx="10.5" cy="12" r="1.3" />
        <circle className="k" cx="15" cy="12" r="1.3" />
        <circle className="k" cx="19.5" cy="12" r="1.3" />
        <path className="wide-ish" d="M18 22c-2 0-3 .8-3 2.5V26c0 1-.7 1.7-2 1.7 1.3 0 2 .7 2 1.7v1.5c0 1.7 1 2.5 3 2.5M30 22c2 0 3 .8 3 2.5V26c0 1 .7 1.7 2 1.7-1.3 0-2 .7-2 1.7v1.5c0 1.7-1 2.5-3 2.5" />
        <circle className="y" cx="24" cy="27.7" r="2.4" />
        {spark(41, 42, 4)}
      </>
    ),
  },
} as const satisfies Record<string, { tone: DrawnTone; art: ReactNode }>;

export type DrawnName = keyof typeof DRAWN;

export function isDrawn(name: string): name is DrawnName {
  return Object.hasOwn(DRAWN, name);
}
