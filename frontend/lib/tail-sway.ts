export type SwayPart = "tail" | "ear";

export interface SwayBone {
  part: SwayPart;
  side: number;
  link: number;
  links: number;
}

const FULL_TURN = Math.PI * 2;
const DEGREE = Math.PI / 180;
const TAIL_REACH = 13 * DEGREE;
const EAR_DRIFT = 2.4 * DEGREE;
const EAR_FLICK = 9 * DEGREE;
const FLICK_EVERY = 5.3;
const FLICK_LENGTH = 0.42;
const EASE_IN = 1.2;
const NAME = /^(Tail|Ear)[A-Z]?_/;

export function swayPart(name: string): SwayPart | null {
  const found = NAME.exec(name);
  if (!found) return null;
  return found[1] === "Tail" ? "tail" : "ear";
}

function wave(seconds: number, period: number, shift: number): number {
  return Math.sin((seconds / period) * FULL_TURN + shift);
}

function scatter(seed: number): number {
  const value = Math.sin(seed * 127.1 + 11.7) * 43758.5453;
  return value - Math.floor(value);
}

function flick(seconds: number, side: number): number {
  const shifted = seconds + side * 1.9;
  const round = Math.floor(shifted / FLICK_EVERY);
  const start = scatter(round * 2 + side) * (FLICK_EVERY - FLICK_LENGTH);
  const at = (shifted - round * FLICK_EVERY - start) / FLICK_LENGTH;
  if (at <= 0 || at >= 1) return 0;
  return Math.sin(at * Math.PI) ** 2;
}

function tailAngle(seconds: number, bone: SwayBone): number {
  const lag = bone.link * 0.5 + bone.side * 0.8;
  const strength = 0.75 + 0.25 * wave(seconds, 13.1, 0.4);
  const swing = 0.72 * wave(seconds, 3.9, -lag) + 0.28 * wave(seconds, 2.3, 1.1 - lag * 1.3);
  return (TAIL_REACH / bone.links) * strength * swing;
}

function earAngle(seconds: number, bone: SwayBone): number {
  const lag = bone.link * 0.6 + bone.side * 1.4;
  const drift = 0.7 * wave(seconds, 4.7, -lag) + 0.3 * wave(seconds, 2.9, 0.6 - lag);
  return (EAR_DRIFT * drift + EAR_FLICK * flick(seconds, bone.side)) / bone.links;
}

export function swayAngle(seconds: number, bone: SwayBone): number {
  const start = Math.min(seconds / EASE_IN, 1);
  return start * (bone.part === "tail" ? tailAngle(seconds, bone) : earAngle(seconds, bone));
}
