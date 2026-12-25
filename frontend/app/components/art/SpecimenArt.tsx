import { useId, type CSSProperties, type ReactNode } from "react";
import { cn } from "@/lib/cn";
import {
  placeholderArt,
  type ArtSource,
  type ArtSpec,
  type GlyphName,
} from "@/lib/placeholder-art";
import type { Biome } from "@/types/game-data";
import { KOOKOO_ART, KookooBig } from "@/app/components/shell/Kookoo";

type Drawn = Exclude<GlyphName, "portrait" | "planet" | "sheet">;

const DRAWINGS: Record<Drawn, ReactNode> = {
  fish: (
    <>
      <path className="b" d="M18 15.500c3-5 9-6 13-3l-2 4z" />
      <path
        className="a"
        d="M7 24c4-8 13-12 22-9 3 1 5.500 2.500 7 4.500l6-6c-1.500 7-1.500 14 0 21l-6-6c-1.500 2-4 3.500-7 4.500-9 3-18-1-22-9z"
      />
      <path className="b" d="M9 26c6 2.500 14 3 21 .500-1 3-3 4.500-6 5.500-6 1.500-11-1-15-6z" />
      <path d="M19 18.500c1.500 3.500 1.500 7.500 0 11" />
      <circle className="k" cx="14" cy="22" r="1.500" />
    </>
  ),
  eel: (
    <>
      <path d="M9 30c4-12 11-12 15-4s11 8 15-6" strokeWidth="10" />
      <path className="core" d="M9 30c4-12 11-12 15-4s11 8 15-6" strokeWidth="6" />
      <path d="M37 22l5-6" />
      <circle className="k" cx="10" cy="27.500" r="1.300" />
    </>
  ),
  angler: (
    <>
      <path d="M19 15.500c-1-6-6-8-11-6" />
      <circle className="b" cx="7" cy="10" r="3" />
      <path
        className="a"
        d="M9 26c2-8 9-13 17-12 5 1 8 4 10 7l6-5c-1.500 6-1.500 12 0 18l-6-5c-2 4-6 7-11 7-8 0-14-4-16-10z"
      />
      <path d="M9.500 27.500l7 1.500" />
      <circle className="w" cx="18" cy="22" r="3" />
      <circle className="k" cx="18" cy="22" r="1.200" />
    </>
  ),
  beetle: (
    <>
      <path d="M21 10l-3-5M27 10l3-5M12.500 22l-6-2M12 29H5.500M13.500 36l-5 3M35.500 22l6-2M36 29h6.500M34.500 36l5 3" />
      <path className="k" d="M17 15a7 6 0 0 1 14 0z" />
      <ellipse className="a" cx="24" cy="28" rx="12" ry="13.500" />
      <path d="M24 14.500v27" />
      <circle className="k" cx="18.500" cy="23" r="2" />
      <circle className="k" cx="29.500" cy="23" r="2" />
      <circle className="k" cx="19" cy="33" r="2.200" />
      <circle className="k" cx="29" cy="33" r="2.200" />
    </>
  ),
  bee: (
    <>
      <ellipse className="w" cx="22" cy="15" rx="6" ry="8" transform="rotate(-25 22 15)" />
      <ellipse className="w" cx="31" cy="15.500" rx="5" ry="7" transform="rotate(20 31 15.500)" />
      <path d="M9 24l-3-5M39 29l4 1" />
      <ellipse className="a" cx="26" cy="29" rx="13" ry="9" />
      <path d="M21 20.800v16.400M27 20v18M33 21.500v15" />
      <circle className="k" cx="11.500" cy="28" r="5" />
    </>
  ),
  firefly: (
    <>
      <ellipse className="w" cx="22" cy="15" rx="6" ry="8" transform="rotate(-25 22 15)" />
      <ellipse className="w" cx="31" cy="15.500" rx="5" ry="7" transform="rotate(20 31 15.500)" />
      <path d="M9 24l-3-5" />
      <ellipse className="a" cx="26" cy="29" rx="13" ry="9" />
      <path className="b" d="M30 20.500c5 1 9 4 9 8.500s-4 7.500-9 8.500z" />
      <path d="M22 20.500v17" />
      <circle className="k" cx="11.500" cy="28" r="5" />
      <path d="M43 22l2-2M44 29h3M43 36l2 2" />
    </>
  ),
  winged: (
    <>
      <path className="b" d="M24 26c-8 0-13 5-11 10 2 4 9 2 11-6z" />
      <path className="b" d="M24 26c8 0 13 5 11 10-2 4-9 2-11-6z" />
      <path className="a" d="M24 23C21 13 12 8 8 12c-4 5 2 13 16 13z" />
      <path className="a" d="M24 23c3-10 12-15 16-11 4 5-2 13-16 13z" />
      <path d="M23 18c-1-4-3-6-6-7M25 18c1-4 3-6 6-7" />
      <ellipse className="k" cx="24" cy="27" rx="2" ry="9" />
    </>
  ),
  bird: (
    <>
      <path className="b" d="M36 24l8-6v9z" />
      <path d="M21 38v5M28 38v5" />
      <path className="a" d="M9 25c0-8 7-14 15-14s14 6 14 14-6 13-14 13S9 33 9 25z" />
      <path className="b" d="M21 25c5-3 11-2 15 2-2 5-8 7-13 5z" />
      <path className="y" d="M9.500 21l-6 2.500 6 2.500z" />
      <circle className="k" cx="16" cy="21" r="1.600" />
    </>
  ),
  owl: (
    <>
      <path className="a" d="M14 14l-2-8 7 3.500M34 14l2-8-7 3.500" />
      <path d="M19 42v2.500M29 42v2.500" />
      <path className="a" d="M12 20c0-7 5-12 12-12s12 5 12 12v10c0 7-5 12-12 12s-12-5-12-12z" />
      <path className="b" d="M12 25c3 2 4 8 2 13-1.500-2-2-4-2-7zM36 25c-3 2-4 8-2 13 1.500-2 2-4 2-7z" />
      <circle className="w" cx="18.500" cy="20" r="5" />
      <circle className="w" cx="29.500" cy="20" r="5" />
      <circle className="k" cx="18.500" cy="20" r="1.800" />
      <circle className="k" cx="29.500" cy="20" r="1.800" />
      <path className="y" d="M22 24.500l2 4 2-4z" />
      <path d="M20 33l2 2 2-2 2 2 2-2" />
    </>
  ),
  hedgehog: (
    <>
      <path d="M17 36v3.500M33 36v3.500" />
      <path
        className="a"
        d="M13 36c-3-4-3-10 0-14l-1-5 5 2 2-5 4 3 4-5 3 5 5-3v5l5-1-2 5c4 4 5 9 3 13z"
      />
      <path className="b" d="M6 33c2-5 6-8 11-9 2 4 2 8 0 12H9c-2 0-3-1-3-3z" />
      <circle className="k" cx="6.500" cy="32.500" r="1.700" />
      <circle className="k" cx="12" cy="29.500" r="1.300" />
    </>
  ),
  frog: (
    <>
      <path d="M11 39l-4 3M37 39l4 3" />
      <circle className="a" cx="16" cy="18" r="5.500" />
      <circle className="a" cx="32" cy="18" r="5.500" />
      <path className="a" d="M7 31c0-8 7-13 17-13s17 5 17 13c0 6-7 9-17 9S7 37 7 31z" />
      <ellipse className="b" cx="24" cy="35" rx="8" ry="3.500" />
      <path d="M16 27.500c4 2.500 12 2.500 16 0" />
      <circle className="k" cx="16" cy="17.500" r="2" />
      <circle className="k" cx="32" cy="17.500" r="2" />
    </>
  ),
  gecko: (
    <>
      <path d="M18 19l-7 2M22 16l7-3M24 31l-7 3M30 28l7-3" />
      <path d="M15 11c9 4 1 13 9 17s7 11 14 9" strokeWidth="9" />
      <path className="core" d="M15 11c9 4 1 13 9 17s7 11 14 9" strokeWidth="5" />
      <circle className="a" cx="14" cy="10" r="5.500" />
      <circle className="k" cx="12" cy="8.500" r="1.100" />
      <circle className="k" cx="16.500" cy="8" r="1.100" />
    </>
  ),
  snail: (
    <>
      <path d="M8 24l-2-6M11 24l2-6" />
      <circle className="k" cx="6" cy="17" r="1.300" />
      <circle className="k" cx="13" cy="17" r="1.300" />
      <path className="b" d="M6 38c-1-6 0-12 3-14 3 0 4 3 4 6v3h25c3 0 5 2 5 5z" />
      <circle className="a" cx="28" cy="24" r="12" />
      <path d="M28 25c2 0 3-1.500 3-3 0-3-2.500-5-5.500-5-4 0-7 3-7 7.500" />
    </>
  ),
  root: (
    <>
      <path
        className="g"
        d="M24 19c-1-6-5-10-11-11 0 6 4 11 11 11zM24 19c1-6 5-10 11-11 0 6-4 11-11 11zM24 19c-2.500-5-2.500-11 0-15 2.500 4 2.500 10 0 15z"
      />
      <path
        className="a"
        d="M24 19c8 0 13 5 13 11 0 6-5 9-10 10l-3 5-3-5c-5-1-10-4-10-10 0-6 5-11 13-11z"
      />
      <path d="M17 27c2-1.500 4-2 6-2" />
    </>
  ),
  taproot: (
    <>
      <path
        className="g"
        d="M24 15c-1-5-4-8-9-9 0 5 3 9 9 9zM24 15c1-5 4-8 9-9 0 5-3 9-9 9zM24 15c-2-4-2-8 0-12 2 4 2 8 0 12z"
      />
      <path className="a" d="M16 19c0-3 4-4 8-4s8 1 8 4c0 8-4 18-8 26-4-8-8-18-8-26z" />
      <path d="M19 24h5M26 30h3M21 35h4" />
    </>
  ),
  gourd: (
    <>
      <path d="M24 16c0-4 1.500-6 4-7" />
      <path className="g" d="M28 9c4-3 9-2 11 2-4 3-9 2-11-2z" />
      <ellipse className="a" cx="24" cy="29.500" rx="17" ry="13" />
      <path d="M24 16.500c-7 4-7 22 0 26M24 16.500c7 4 7 22 0 26" />
    </>
  ),
  wheat: (
    <>
      <path d="M24 45V14" />
      <path className="g" d="M24 42c5 0 8-2 9-6-5 0-8 2-9 6z" />
      <path
        className="a"
        d="M24 18c-6 0-9-3-9-8 6 0 9 3 9 8zM24 18c6 0 9-3 9-8-6 0-9 3-9 8zM24 25c-6 0-9-3-9-8 6 0 9 3 9 8zM24 25c6 0 9-3 9-8-6 0-9 3-9 8zM24 32c-6 0-9-3-9-8 6 0 9 3 9 8zM24 32c6 0 9-3 9-8-6 0-9 3-9 8zM24 13c-3-3-3-7 0-10 3 3 3 7 0 10z"
      />
    </>
  ),
  corn: (
    <>
      <path className="a" d="M24 4c5 0 8 6 8 14s-3 18-8 22c-5-4-8-14-8-22S19 4 24 4z" />
      <path d="M18 12h12M16.500 18h15M16.500 24h15M24 5v20" />
      <path
        className="g"
        d="M24 44c-8-2-12-9-11-18 6 2 10 8 11 18zM24 44c8-2 12-9 11-18-6 2-10 8-11 18z"
      />
    </>
  ),
  berry: (
    <>
      <path d="M24 20V9" />
      <path className="g" d="M24 12c4-5 10-5 14-1-4 5-10 5-14 1z" />
      <circle className="a" cx="17" cy="27" r="8" />
      <circle className="a" cx="31" cy="27" r="8" />
      <circle className="a" cx="24" cy="36" r="8" />
      <path d="M12.500 25a4.500 4.500 0 0 1 3-3M26.500 25a4.500 4.500 0 0 1 3-3M19.500 34a4.500 4.500 0 0 1 3-3" />
    </>
  ),
  log: (
    <>
      <path className="a" d="M17 22l-3-8h6l2 8" />
      <path className="a" d="M6 30c0-4 3-8 7-8h23v16H13c-4 0-7-4-7-8z" />
      <ellipse className="b" cx="36" cy="30" rx="5" ry="8" />
      <ellipse cx="36" cy="30" rx="2" ry="3.500" />
      <path d="M12 28h12M15 33h9" />
    </>
  ),
  clay: (
    <>
      <path className="a" d="M5 38c0-9 6-17 15-17 3 0 5-4 9-3 8 2 14 10 14 20z" />
      <path className="b" d="M18 30c2-3 8-3 10 0-2 3-8 3-10 0z" />
      <path d="M11 33c1-2 2-3 4-4M33 27c2 1 3 3 4 5M3 38h42" />
    </>
  ),
  mushroom: (
    <>
      <path className="w" d="M19 26h10l2 13c0 3-3 4-7 4s-7-1-7-4z" />
      <path className="a" d="M5 26C5 16 13 8 24 8s19 8 19 18z" />
      <circle className="w" cx="15" cy="19" r="2.500" />
      <circle className="w" cx="26" cy="14" r="2.200" />
      <circle className="w" cx="34" cy="20" r="2.300" />
    </>
  ),
  drop: (
    <>
      <path className="a" d="M24 5c7 10 12 16 12 24a12 12 0 0 1-24 0c0-8 5-14 12-24z" />
      <circle className="b" cx="28" cy="25" r="2.800" />
      <path d="M18 30a6 6 0 0 0 5 6" />
    </>
  ),
  shard: (
    <>
      <path className="a" d="M24 4l13 13-6 26H17l-6-26z" />
      <path className="b" d="M24 4l13 13H11z" />
      <path d="M18 17l6 26 6-26" />
    </>
  ),
  crystal: (
    <>
      <path className="b" d="M11 24l5 6v13H6V30z" />
      <path className="b" d="M37 21l5 7v15H32V28z" />
      <path className="a" d="M24 5l7 11v27H17V16z" />
      <path d="M17 16h14M24 16v27M3 43h42" />
    </>
  ),
  tuft: (
    <>
      <path d="M24 30v14" />
      <path
        className="g"
        d="M24 41c-5 0-8-2-9-6 5 0 8 2 9 6zM24 38c5 0 8-2 9-6-5 0-8 2-9 6z"
      />
      <path
        className="w"
        d="M13 23a7 7 0 0 1 5-12 7.500 7.500 0 0 1 13 0 7 7 0 0 1 4 12 6 6 0 0 1-7 6 6 6 0 0 1-8 0 6 6 0 0 1-7-6z"
      />
      <path d="M19 21c1 2 3 3 5 3s4-1 5-3" />
    </>
  ),
  chair: (
    <>
      <path d="M15 30v14M33 30v14" />
      <rect className="a" x="12" y="5" width="6" height="23" rx="2" />
      <rect className="b" x="12" y="24" width="24" height="6" rx="2" />
    </>
  ),
  bench: (
    <>
      <path d="M10 18v6M38 18v6M10 31v12M38 31v12M24 18v6" />
      <rect className="a" x="5" y="11" width="38" height="7" rx="2" />
      <rect className="a" x="5" y="24" width="38" height="7" rx="2" />
    </>
  ),
  table: (
    <>
      <path d="M9 21v23M39 21v23M9 33h30" />
      <path className="b" d="M18 7h12c0 4-2 7-6 7s-6-3-6-7z" />
      <rect className="a" x="4" y="14" width="40" height="7" rx="2" />
    </>
  ),
  bed: (
    <>
      <path d="M7 41v3M41 41v3" />
      <rect className="w" x="11" y="25" width="27" height="9" rx="1.500" />
      <path className="b" d="M21 25h17v9H21z" />
      <ellipse className="w" cx="16" cy="23" rx="4.500" ry="2.800" />
      <rect className="a" x="4" y="9" width="7" height="32" rx="2" />
      <rect className="a" x="38" y="21" width="6" height="20" rx="2" />
    </>
  ),
  shelf: (
    <>
      <rect className="a" x="9" y="4" width="30" height="40" rx="2" />
      <rect className="w" x="12.500" y="7" width="23" height="34" />
      <rect className="b" x="14" y="9" width="4" height="8" />
      <rect className="a" x="18" y="8" width="4" height="9" />
      <rect className="b" x="26" y="22" width="4" height="8" />
      <rect className="a" x="30" y="21" width="4" height="9" />
      <rect className="b" x="15" y="36" width="11" height="5" />
      <path d="M12.500 17h23M12.500 30h23" />
    </>
  ),
  lamp: (
    <>
      <path d="M24 24v15" />
      <path className="b" d="M15 43c0-3 4-4 9-4s9 1 9 4z" />
      <path className="a" d="M16 7h16l6 17H10z" />
    </>
  ),
  lantern: (
    <>
      <path d="M18 12a6 6 0 0 1 12 0" />
      <rect className="a" x="13" y="14" width="22" height="26" rx="3" />
      <path
        className="b"
        d="M24 20c3 4 4.500 6 4.500 9a4.500 4.500 0 0 1-9 0c0-3 1.500-5 4.500-9z"
      />
      <path d="M11 14h26M11 40h26" strokeWidth="3" />
    </>
  ),
  stove: (
    <>
      <rect className="b" x="26" y="5" width="11" height="6" rx="1" />
      <rect className="a" x="7" y="11" width="34" height="32" rx="2" />
      <rect className="w" x="13" y="25" width="22" height="12" rx="1.500" />
      <path d="M7 20h34M17 31h14" />
      <circle className="k" cx="13" cy="15.500" r="1.500" />
      <circle className="k" cx="19" cy="15.500" r="1.500" />
    </>
  ),
  hammock: (
    <>
      <path d="M7 7v36M41 7v36M3 43h8M37 43h8" />
      <path className="a" d="M7 13c7 15 27 15 34 0-1 20-33 20-34 0z" />
      <path d="M17 23c0 5 1 8 3 10M31 23c0 5-1 8-3 10" />
    </>
  ),
  telescope: (
    <>
      <path d="M23 25l-9 19M23 25l9 19M23 25v19" />
      <path className="a" d="M7 19L32 8l4 9-25 11z" />
      <path className="b" d="M32 8l6-2.500 4 9-6 2.500z" />
    </>
  ),
  rug: (
    <>
      <ellipse className="a" cx="24" cy="27" rx="20" ry="13" />
      <ellipse className="b" cx="24" cy="27" rx="12.500" ry="7.500" />
      <ellipse className="a" cx="24" cy="27" rx="4.500" ry="2.500" />
    </>
  ),
  chime: (
    <>
      <path d="M24 3v6M9 9h30M14 9v13M24 9v19M34 9v13" />
      <path className="a" d="M14 22c4 0 6 3 6 6-2 2-10 2-12 0 0-3 2-6 6-6z" />
      <path className="b" d="M24 28c4 0 6 3 6 6-2 2-10 2-12 0 0-3 2-6 6-6z" />
      <path className="a" d="M34 22c4 0 6 3 6 6-2 2-10 2-12 0 0-3 2-6 6-6z" />
    </>
  ),
  stall: (
    <>
      <path d="M11 20v22M37 20v22" />
      <rect className="w" x="11" y="26" width="26" height="16" rx="1" />
      <rect className="b" x="14" y="31" width="9" height="8" rx="1" />
      <circle className="c" cx="30" cy="33" r="3.500" />
      <path className="a" d="M6 12l4-7h28l4 7v4a4 4 0 0 1-9 0 4.500 4.500 0 0 1-9 0 4.500 4.500 0 0 1-9 0 4 4 0 0 1-9 0z" />
      <path d="M15 5l-2 11M24 5v11M33 5l2 11" />
    </>
  ),
  hanger: (
    <>
      <path d="M24 12a4 4 0 1 1 4-4" />
      <path className="a" d="M24 12l-17 10c-2 1-1.500 3.500 1 3.500h32c2.500 0 3-2.500 1-3.500z" />
      <path
        className="b"
        d="M14 25.500l-4 6 5 2.500v10h18v-10l5-2.500-4-6c-2 2-5 3.500-10 3.500s-8-1.500-10-3.500z"
      />
      <path d="M24 29v15" />
    </>
  ),
  prize: (
    <>
      <path className="b" d="M24 15c-3-7-11-9-12-4s7 5 12 4c5 1 13 1 12-4s-9-3-12 4z" />
      <rect className="a" x="8" y="15" width="32" height="8" rx="2" />
      <rect className="a" x="11" y="23" width="26" height="20" rx="2" />
      <path className="y" d="M21 15h6v28h-6z" />
      <path d="M27 15v28M21 15v28" />
    </>
  ),
  basket: (
    <>
      <circle className="a" cx="18" cy="19" r="7" />
      <circle className="a" cx="31" cy="18" r="7" />
      <path className="g" d="M31 11c1-4 4-6 8-6 0 4-3 7-8 6z" />
      <path className="b" d="M7 23h34l-4 19H11z" />
      <path d="M8.500 30h31M10 36h28M18 23l2 19M30 23l-2 19" />
    </>
  ),
  wardrobe: (
    <>
      <path d="M13 44v-3M35 44v-3" />
      <rect className="a" x="9" y="5" width="30" height="36" rx="3" />
      <path className="b" d="M12 8h11v30H12zM25 8h11v30H25z" />
      <path d="M24 5v36" />
      <circle className="k" cx="21" cy="23" r="1.300" />
      <circle className="k" cx="27" cy="23" r="1.300" />
    </>
  ),
  vase: (
    <>
      <path
        className="a"
        d="M19 5h10v6c5 4 9 9 9 16 0 9-6 16-14 16S10 36 10 27c0-7 4-12 9-16z"
      />
      <path
        className="b"
        d="M10.500 24c8 3 19 3 27 0 .500 2 .500 5 0 7-8 3-19 3-27 0-.500-2-.500-5 0-7z"
      />
      <path d="M17 5h14" />
    </>
  ),
};

function Planet({ biome }: { biome: Biome }) {
  const clip = useId();
  const globe = (
    <>
      <clipPath id={clip}>
        <circle cx="24" cy="28" r="15" />
      </clipPath>
      <circle className="a" cx="24" cy="28" r="15" />
      <g clipPath={`url(#${clip})`}>
        <ellipse className="b" cx="14" cy="22" rx="8.500" ry="5" transform="rotate(-28 14 22)" />
        <ellipse className="b" cx="32" cy="37" rx="11" ry="5.500" transform="rotate(-14 32 37)" />
        <ellipse className="b" cx="34" cy="23.500" rx="3" ry="1.800" transform="rotate(-14 34 23.500)" />
      </g>
      <circle cx="24" cy="28" r="15" />
    </>
  );
  switch (biome) {
    case "meadow":
      return (
        <>
          <path d="M31.500 15l3 -5.200M16.500 15l-2-3.500M16.500 15l.500-4" />
          <circle className="g" cx="33.200" cy="7.400" r="2.600" />
          <circle className="g" cx="37.400" cy="6.800" r="2.600" />
          <circle className="g" cx="36.400" cy="10.800" r="2.600" />
          <circle className="w" cx="8" cy="11" r="2.500" />
          {globe}
        </>
      );
    case "forest":
      return (
        <>
          <path className="b" d="M25 13.500l4.500-11 4.500 12.500zM20.500 14l2.500-6.500 3 5.500z" />
          <circle className="w" cx="41" cy="9" r="2.500" />
          {globe}
        </>
      );
    case "shore":
      return (
        <>
          <path d="M31.500 15c1.500-3 1.500-6 0-9M31.500 6c-2.500-1.500-5-1-6 1M31.500 6c2.500-1.500 5-1 6 1M31.500 6c-.500-2.500.500-4 2.500-5" />
          <circle className="w" cx="9" cy="10" r="2.500" />
          {globe}
        </>
      );
    case "desert":
      return (
        <>
          <path d="M18 16.500V6.500M18 12.500h-3.500V9M18 10.500h3.500V7.500" />
          <circle className="w" cx="40" cy="10" r="2.500" />
          {globe}
        </>
      );
    case "tundra":
      return (
        <>
          <path className="b" d="M14.500 16.500l2.500-12 5 9.500zM21 14l2-6 3.500 5z" />
          <circle className="w" cx="41" cy="11" r="2.500" />
          {globe}
        </>
      );
    case "cavern":
      return (
        <>
          <path className="b" d="M24.500 13.500l2.500-10 4.500 4-1 8zM31 15.500l4.500-6 2.500 5-3.500 4z" />
          <circle className="w" cx="8" cy="12" r="2.500" />
          {globe}
        </>
      );
    default:
      return (
        <>
          <path className="b" d="M6 12.500c0-2.500 2-4 4.500-4s4.500 1.500 4.500 4c0 1.500-2 2.500-4.500 2.500S6 14 6 12.500z" />
          <path className="g" d="M8 9.500c1-2 4-2 5 0" />
          <path className="b" d="M33 9c0-2 1.500-3.500 3.500-3.500S40 7 40 9c0 1.200-1.500 2-3.500 2S33 10.200 33 9z" />
          <circle className="w" cx="41" cy="17" r="1.800" />
          {globe}
          <path d="M5 30c2 4 10 5.500 19 5.500S41 34 43 30" />
        </>
      );
  }
}


const HEADS: ReactNode[] = [
  <circle key="head-round" className="a" cx="24" cy="25" r="12" />,
  <ellipse key="head-wide" className="a" cx="24" cy="26" rx="14.500" ry="11" />,
  <ellipse key="head-tall" className="a" cx="24" cy="24.500" rx="10.500" ry="13.500" />,
  <path
    key="head-pointed"
    className="a"
    d="M11 21c0-7 5.500-11 13-11s13 4 13 11c0 6.500-7 15-13 16.500C18 36 11 27.500 11 21z"
  />,
];

const EARS: ReactNode[] = [
  <>
    <circle className="a" cx="14.500" cy="15" r="4.500" />
    <circle className="a" cx="33.500" cy="15" r="4.500" />
  </>,
  <>
    <circle className="a" cx="11.500" cy="14" r="7" />
    <circle className="a" cx="36.500" cy="14" r="7" />
    <circle className="b" cx="11.500" cy="14" r="3" />
    <circle className="b" cx="36.500" cy="14" r="3" />
  </>,
  <path key="pointed" className="a" d="M11.500 22l.500-14.500 10 7.500zM36.500 22l-.500-14.500-10 7.500z" />,
  <>
    <ellipse className="a" cx="17.500" cy="9.500" rx="3.800" ry="9" transform="rotate(-10 17.500 9.500)" />
    <ellipse className="a" cx="30.500" cy="9.500" rx="3.800" ry="9" transform="rotate(10 30.500 9.500)" />
  </>,
  <path
    key="droopy"
    className="a"
    d="M13 17c-7-1-10 6-7.500 15 4.500 0 8-4 9.500-10zM35 17c7-1 10 6 7.500 15-4.500 0-8-4-9.500-10z"
  />,
  <path key="crest" className="b" d="M19 14.500c-2.500-4.500-1-9 2-11 0 3 1 4.500 2.500 5.500 1-2.500 3-4 5.500-4-2 2.500-2 6-.500 9.500z" />,
];

const MUZZLES: ReactNode[] = [
  <>
    <ellipse className="w" cx="24" cy="29.500" rx="5" ry="3.800" />
    <ellipse className="k" cx="24" cy="28" rx="1.600" ry="1.100" />
    <path d="M24 29v2" />
  </>,
  <path key="beak" className="y" d="M20.500 26.500h7L24 32z" />,
  <>
    <path className="k" d="M22.600 27h2.800L24 28.800z" />
    <path d="M24 28.800v1.200M24 30c-1 1.300-2.600 1.300-3.400.200M24 30c1 1.300 2.600 1.300 3.400.200" />
  </>,
];

const EYES = (
  <>
    <circle className="k" cx="19" cy="23" r="1.500" />
    <circle className="k" cx="29" cy="23" r="1.500" />
  </>
);

const MOOD: Record<string, ReactNode> = {
  cheerful: (
    <>
      {EYES}
      <circle cx="15.500" cy="27.500" r="2" stroke="none" style={{ fill: "var(--art-rose)" }} />
      <circle cx="32.500" cy="27.500" r="2" stroke="none" style={{ fill: "var(--art-rose)" }} />
    </>
  ),
  sleepy: <path d="M17 22.500c1.300 1.600 2.700 1.600 4 0M27 22.500c1.300 1.600 2.700 1.600 4 0" />,
  bookish: (
    <>
      {EYES}
      <circle cx="19" cy="23" r="3.700" strokeWidth="1.500" />
      <circle cx="29" cy="23" r="3.700" strokeWidth="1.500" />
      <path d="M22.700 23h2.600" strokeWidth="1.500" />
    </>
  ),
  sporty: (
    <>
      <path className="b" d="M13.500 18.500c7-3 14-3 21 0l-.800 3.200c-6.500-2.700-12.900-2.700-19.400 0z" />
      {EYES}
    </>
  ),
  grumpy: (
    <>
      {EYES}
      <path d="M16.500 19.200l5 1.800M31.500 19.200l-5 1.800" />
    </>
  ),
  dreamy: (
    <>
      <path d="M17 23.500c1.300-1.600 2.700-1.600 4 0M27 23.500c1.300-1.600 2.700-1.600 4 0" />
      <circle className="y" cx="34.500" cy="16.500" r="2.600" />
      <circle className="k" cx="34.500" cy="16.500" r=".900" />
    </>
  ),
};

function Portrait({ variant, mood }: { variant: number; mood?: string }) {
  const head = variant % HEADS.length;
  const ears = Math.floor(variant / 4) % EARS.length;
  const muzzle = Math.floor(variant / 24) % MUZZLES.length;
  return (
    <>
      <path className="b" d="M13 37c6 4 16 4 22 0l3 8H10z" />
      {EARS[ears]}
      {HEADS[head]}
      {MUZZLES[muzzle]}
      {(mood && MOOD[mood]) ?? EYES}
    </>
  );
}

function colors(spec: ArtSpec): CSSProperties {
  return {
    "--art-a": `var(--art-${spec.a})`,
    "--art-b": `var(--art-${spec.b})`,
  } as CSSProperties;
}

function draw(spec: ArtSpec): ReactNode {
  if (spec.glyph === "portrait") return <Portrait variant={spec.variant} mood={spec.mood} />;
  if (spec.glyph === "planet") return <Planet biome={spec.biome ?? "meadow"} />;
  if (spec.glyph === "sheet") {
    return (
      <>
        <path className="w" d="M8 4h23l9 9v31H8z" />
        <path className="b" d="M31 4v9h9z" />
        {spec.inner && spec.inner.glyph !== "sheet" ? (
          <g
            transform="translate(11.500 17) scale(0.520)"
            strokeWidth="3.200"
            style={colors(spec.inner)}
          >
            {draw(spec.inner)}
          </g>
        ) : (
          <path d="M14 21h14M14 28h20M14 35h11" />
        )}
      </>
    );
  }
  return DRAWINGS[spec.glyph];
}

const ICON_SIZE = 96;

export interface SpecimenArtProps {
  source: ArtSource;
  label?: string;
  className?: string;
  eager?: boolean;
}

export function SpecimenArt({ source, label, className, eager = false }: SpecimenArtProps) {
  if (source.icon === KOOKOO_ART) {
    return <KookooBig label={label} className={cn("own-art", className ?? "size-full")} />;
  }
  if (source.icon && /[/.]/.test(source.icon)) {
    return (
      // eslint-disable-next-line @next/next/no-img-element
      <img
        src={source.icon}
        alt={label ?? ""}
        width={ICON_SIZE}
        height={ICON_SIZE}
        loading={eager ? "eager" : "lazy"}
        decoding="async"
        className={cn("block", source.kind === "islet" ? "object-cover" : "object-contain", className ?? "size-full")}
      />
    );
  }
  const spec = placeholderArt(source);
  return (
    <svg
      viewBox="0 0 48 48"
      role={label ? "img" : undefined}
      aria-label={label}
      aria-hidden={label ? undefined : true}
      className={cn("art", className ?? "size-full")}
      style={colors(spec)}
    >
      {draw(spec)}
    </svg>
  );
}
