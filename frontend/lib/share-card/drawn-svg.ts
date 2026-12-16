import { Fragment, isValidElement, type ReactNode } from "react";
import { DRAWN, type DrawnName } from "@/app/components/icons/drawn";
import { token, type CardToken } from "./palette";

const FILLS: Record<string, CardToken> = {
  a: "art-stone",
  b: "art-sand",
  w: "art-paper",
  g: "art-leaf",
  y: "art-sun",
  r: "art-rose",
  c: "art-coral",
  e: "art-red",
  s: "art-sky",
  u: "art-water",
  o: "art-wood",
  m: "art-amber",
  l: "art-lilac",
  d: "art-sand",
  t: "art-stone",
  n: "art-moss",
};

export const DRAWN_TONES: Record<(typeof DRAWN)[DrawnName]["tone"], CardToken> = {
  mustard: "art-tile-mustard",
  olive: "art-tile-olive",
  sage: "art-tile-sage",
  moss: "art-tile-moss",
  slate: "art-tile-slate",
  tan: "art-tile-tan",
  lilac: "art-tile-lilac",
  rose: "art-tile-rose",
};

function drawnStyle(): string {
  const line = token("art-line");
  return [
    `svg{fill:none;stroke:${line};stroke-width:2.25;stroke-linecap:round;stroke-linejoin:round}`,
    ...Object.entries(FILLS).map(([name, color]) => `.${name}{fill:${token(color)}}`),
    `.k{fill:${line};stroke:none}`,
    `.core{stroke:${token("art-stone")}}`,
    `.h{fill:${line};fill-opacity:.16}`,
    `.i{fill:${token("art-paper")};fill-opacity:.7}`,
    `.x{stroke:none}`,
    `.ws{stroke:${token("art-paper")}}`,
    `.ys{stroke:${token("art-sun")}}`,
    `.thin{stroke-width:1.25}`,
    `.wide-ish{stroke-width:3}`,
    `.wide{stroke:${line};stroke-width:5.5}`,
  ].join("");
}

const ATTRIBUTE_NAMES: Record<string, string> = { className: "class" };

function attributeName(name: string): string {
  return ATTRIBUTE_NAMES[name] ?? name.replace(/[A-Z]/g, (letter) => `-${letter.toLowerCase()}`);
}

function escapeAttribute(value: string): string {
  return value.replace(/&/g, "&amp;").replace(/"/g, "&quot;").replace(/</g, "&lt;");
}

export function serializeSvg(node: ReactNode): string {
  if (node === null || node === undefined || typeof node === "boolean") return "";
  if (Array.isArray(node)) return node.map(serializeSvg).join("");
  if (typeof node === "string" || typeof node === "number") return String(node);
  if (!isValidElement(node)) return "";
  const { children, ...props } = node.props as { children?: ReactNode } & Record<string, unknown>;
  if (node.type === Fragment) return serializeSvg(children);
  if (typeof node.type !== "string") return "";
  const attributes = Object.entries(props)
    .filter(([, value]) => typeof value === "string" || typeof value === "number")
    .map(([name, value]) => ` ${attributeName(name)}="${escapeAttribute(String(value))}"`)
    .join("");
  return `<${node.type}${attributes}>${serializeSvg(children)}</${node.type}>`;
}

const drawnCache = new Map<DrawnName, string>();

export function drawnDataUrl(name: DrawnName): string {
  const known = drawnCache.get(name);
  if (known) return known;
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 48 48"><style>${drawnStyle()}</style>${serializeSvg(DRAWN[name].art)}</svg>`;
  const url = `data:image/svg+xml;base64,${Buffer.from(svg).toString("base64")}`;
  drawnCache.set(name, url);
  return url;
}

export function drawnTone(name: DrawnName): string {
  return token(DRAWN_TONES[DRAWN[name].tone]);
}
