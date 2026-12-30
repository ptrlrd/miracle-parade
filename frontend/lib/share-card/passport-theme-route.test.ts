import { beforeEach, describe, expect, it, vi } from "vitest";
import { SAMPLE_PASSPORT_WITH_PRICES } from "./sample";

vi.setConfig({ testTimeout: 60_000 });

const rendered = vi.hoisted(() => ({ calls: [] as unknown[][] }));
const fetched = vi.hoisted(() => ({ source: null as unknown }));

vi.mock("./market-render", () => ({
  renderMarketCard: async (...args: unknown[]) => {
    rendered.calls.push(args);
    return new ArrayBuffer(8);
  },
}));
vi.mock("./fonts", async (original) => ({
  ...(await original<object>()),
  cardFonts: async () => ({ fonts: [] }),
  glyphFonts: async () => [],
}));
vi.mock("./pictures", () => ({ loadPictures: async () => new Map() }));
vi.mock("@/lib/backend", () => ({ backendGetFresh: async () => fetched.source }));

const TOKEN = "Zk3-9_aBcdEfGhIjKlMnOp";

async function themeUsed(source: unknown, format: "wide" | "tall" = "wide") {
  rendered.calls.length = 0;
  fetched.source = source;
  const { passportCard } = await import("./service");
  expect(await passportCard(TOKEN, format)).not.toBeNull();
  return rendered.calls[0][5];
}

describe("the passport image", () => {
  beforeEach(() => {
    rendered.calls.length = 0;
  });

  it("draws with the theme the member saved, wide and tall", async () => {
    for (const theme of ["sunset", "night", "starsea", "paper"]) {
      expect(await themeUsed({ ...SAMPLE_PASSPORT_WITH_PRICES, theme })).toBe(theme);
      expect(await themeUsed({ ...SAMPLE_PASSPORT_WITH_PRICES, theme }, "tall")).toBe(theme);
    }
  });

  it("draws classic when no theme was saved or the name is not known", async () => {
    expect(await themeUsed({ ...SAMPLE_PASSPORT_WITH_PRICES })).toBe("classic");
    expect(await themeUsed({ ...SAMPLE_PASSPORT_WITH_PRICES, theme: null })).toBe("classic");
    expect(await themeUsed({ ...SAMPLE_PASSPORT_WITH_PRICES, theme: "neon" })).toBe("classic");
  });

  it("applies the theme to a passport that fell back to the minimal card", async () => {
    const bare = { ...SAMPLE_PASSPORT_WITH_PRICES, theme: "paper", favorite: null, friends: [], photo: null };
    expect(await themeUsed(bare)).toBe("paper");
  });
});
