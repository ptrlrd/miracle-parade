import { describe, expect, it } from "vitest";
import { priceNameLayout, priceNameRoom, priceRowSizes } from "./market-render";

const NAMES = [
  "Melon",
  "Tomato",
  "Blueberry",
  "Pineapple",
  "Strawberry",
  "Plump Melon",
  "Plump Tomato",
  "Dragon Fruit",
  "Passion Fruit",
  "Stunted Melon",
  "Strange Melon",
  "Stunted Tomato",
  "Strange Tomato",
  "Plump Pineapple",
  "Plump Blueberry",
  "Plump Strawberry",
  "Aqua Crown Melon",
  "Dreamcrown Melon",
  "Stunted Blueberry",
  "Lilac Crown Melon",
  "Jade Crown Tomato",
  "Strange Blueberry",
  "Dreamcrown Tomato",
  "Strange Pineapple",
  "Stunted Pineapple",
  "Frost Crown Melon",
  "Amber Crown Tomato",
  "Strange Strawberry",
  "Stunted Strawberry",
  "Plump Dragon Fruit",
  "Roseate Crown Melon",
  "Nebula Crown Tomato",
  "Plump Passion Fruit",
  "Stunted Dragon Fruit",
  "Dreamcrown Pineapple",
  "Dreamcrown Blueberry",
  "Strange Dragon Fruit",
  "Aqua Crown Blueberry",
  "Jade Crown Pineapple",
  "Roseate Crown Tomato",
  "Stunted Passion Fruit",
  "Dreamcrown Strawberry",
  "Lilac Crown Blueberry",
  "Azure Crown Pineapple",
  "Amber Crown Blueberry",
  "Strange Passion Fruit",
  "Amber Crown Strawberry",
  "Azure Crown Strawberry",
  "Lilac Crown Strawberry",
  "Frost Crown Strawberry",
  "Dreamcrown Dragon Fruit",
  "Roseate Crown Pineapple",
  "Jade Crown Dragon Fruit",
  "Peridot Crown Pineapple",
  "Peridot Crown Blueberry",
  "Azure Crown Dragon Fruit",
  "Lilac Crown Dragon Fruit",
  "Dreamcrown Passion Fruit",
  "Jade Crown Passion Fruit",
  "Azure Crown Passion Fruit",
  "Nebula Crown Dragon Fruit",
  "Roseate Crown Passion Fruit",
  "Peridot Crown Passion Fruit",
];

const CARDS = [
  { card: "wide", width: 408, height: 72, nameCap: 31, priceCap: 44, chrome: 72 },
  { card: "wide without friends", width: 408, height: 88, nameCap: 31, priceCap: 44, chrome: 72 },
  { card: "tall", width: 972, height: 58, nameCap: 48, priceCap: 64, chrome: 96 },
  { card: "tall without friends", width: 972, height: 128, nameCap: 48, priceCap: 64, chrome: 96 },
  { card: "minimal", width: 566, height: 112, nameCap: 32, priceCap: 58, chrome: 72 },
];

describe("price row names", () => {
  for (const config of CARDS) {
    for (const price of ["99", "152", "1520", "21500"]) {
      it(`keeps every real crop name readable on the ${config.card} card at price ${price}`, () => {
        const sizes = priceRowSizes(config.height, config.nameCap, config.priceCap);
        const room = priceNameRoom(config.width, config.height, price, sizes.price, config.chrome);
        for (const name of NAMES) {
          const layout = priceNameLayout(name, room, sizes.name, config.height);
          expect(layout.size, name).toBeGreaterThanOrEqual(12);
          expect(layout.lines, name).toBeLessThanOrEqual(3);
          expect(layout.size * (layout.lines * 1.1 + 0.1), name).toBeLessThanOrEqual(config.height);
        }
      });
    }
  }

  it("keeps a short name on one line at the full size", () => {
    const layout = priceNameLayout("Sun Pumpkin", 400, 31, 72);
    expect(layout).toEqual({ size: 31, lines: 1 });
  });

  it("wraps the longest name instead of shrinking it past reading size when room is tight", () => {
    const layout = priceNameLayout("Roseate Crown Passion Fruit", 200, 31, 72);
    expect(layout.lines).toBeGreaterThan(1);
    expect(layout.size).toBeGreaterThanOrEqual(15);
  });

  it("sets the tall card's four-crop rows at least as large as the wide card's", () => {
    const wide = priceRowSizes(72, 31, 44);
    const tall = priceRowSizes(67, 48, 64, 1.2);
    expect(tall.name).toBeGreaterThanOrEqual(wide.name);
    expect(tall.price).toBeGreaterThanOrEqual(wide.price);
  });
});
