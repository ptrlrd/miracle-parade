import sharp from "sharp";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const looked = vi.hoisted(() => ({ entity: vi.fn(), guide: vi.fn(), news: vi.fn() }));

vi.mock("@/lib/api", () => ({
  getEntity: looked.entity,
  getGuide: looked.guide,
  getNewsItem: looked.news,
  getCommunityPage: async () => null,
  listCommunitySections: async () => [],
  listEntities: async () => [],
  resolveRefs: async () => [],
  sectionCounts: async () => ({}),
}));

const ICONS = "https://cdn.miracleparade.com/icons";
const requested: string[] = [];
let uploaded = true;
let paint: Buffer;

const recipe = {
  id: "recipe.1",
  kind: "recipe",
  slug: "stew",
  icon: `${ICONS}/1_stew.webp`,
  name: { eng: "Miracle Feast Stew", deu: "Wunderfesteintopf", fra: "Ragoût" },
  description: {},
  materials: [],
};

async function route() {
  const { GET } = await import("@/app/og/[...path]/route");
  return (path: string) =>
    GET(new Request(`http://localhost/og/${path}`), { params: Promise.resolve({ path: path.split("/") }) });
}

async function shape(response: Response) {
  const { width, height, format } = await sharp(Buffer.from(await response.arrayBuffer())).metadata();
  return { width, height, format };
}

beforeEach(async () => {
  vi.resetModules();
  requested.length = 0;
  uploaded = true;
  paint ??= await sharp({ create: { width: 1200, height: 630, channels: 3, background: "teal" } }).webp().toBuffer();
  looked.entity.mockReset().mockImplementation(async (kind: string) => (kind === "recipe" ? recipe : null));
  looked.guide.mockReset().mockResolvedValue(null);
  looked.news.mockReset().mockResolvedValue(null);
  vi.stubGlobal("fetch", async (url: string) => {
    requested.push(url);
    if (!url.startsWith(ICONS) || (!uploaded && url.includes("/og/"))) return new Response("no", { status: 404 });
    return new Response(new Uint8Array(paint), { headers: { "content-type": "image/webp" } });
  });
});

afterEach(() => {
  vi.unstubAllGlobals();
  vi.unstubAllEnvs();
});

const LOGO = `${ICONS}/site-logo-light-text.png`;

function serveLogoAsPng() {
  const inner = globalThis.fetch as unknown as (url: string) => Promise<Response>;
  vi.stubGlobal("fetch", async (url: string) => {
    if (url !== LOGO) return inner(url);
    const png = await sharp({ create: { width: 64, height: 64, channels: 4, background: "green" } }).png().toBuffer();
    return new Response(new Uint8Array(png), { headers: { "content-type": "image/png" } });
  });
}

describe("link picture route", { timeout: 120_000 }, () => {
  it("draws a JPEG at .jpg and a PNG at .png, both kept for a week at the edge", async () => {
    serveLogoAsPng();
    const get = await route();
    for (const [extension, type] of [["jpg", "jpeg"], ["png", "png"]] as const) {
      const response = await get(`eng/recipes/stew.${extension}`);
      expect(response.status).toBe(200);
      expect(response.headers.get("content-type")).toBe(`image/${type}`);
      expect(response.headers.get("cache-control")).toBe(
        "public, max-age=86400, s-maxage=604800, stale-while-revalidate=604800",
      );
      expect(await shape(response)).toEqual({ width: 1200, height: 630, format: type });
    }
  });

  it("really paints a WebP backdrop instead of leaving it black", async () => {
    const get = await route();
    const bytes = Buffer.from(await (await get("eng/tools.jpg")).arrayBuffer());
    const { channels } = await sharp(await sharp(bytes).extract({ left: 40, top: 40, width: 100, height: 100 }).toBuffer()).stats();
    expect(channels[0].mean).toBeLessThan(20);
    expect(channels[1].mean).toBeGreaterThan(110);
    expect(channels[2].mean).toBeGreaterThan(110);
  });

  it("serves the older card with a short cache until the art is uploaded", async () => {
    uploaded = false;
    const get = await route();
    for (const [path, format] of [["eng/recipes/stew.jpg", "jpeg"], ["eng/tools.png", "png"]] as const) {
      const response = await get(path);
      expect(response.status).toBe(200);
      expect(response.headers.get("cache-control")).toBe("public, max-age=300, s-maxage=600");
      expect(await shape(response)).toEqual({ width: 1200, height: 630, format });
    }
  });

  it("keeps a card only briefly when one of its pictures could not be reached", async () => {
    serveLogoAsPng();
    const inner = globalThis.fetch as unknown as (url: string) => Promise<Response>;
    vi.stubGlobal("fetch", async (url: string) => {
      if (url.includes("/full/")) throw new Error("timed out");
      return inner(url);
    });
    const response = await (await route())("eng/recipes/stew.jpg");
    expect(response.status).toBe(200);
    expect(response.headers.get("cache-control")).toBe("public, max-age=300, s-maxage=600");
  });

  it("gives an unknown page the home card with a short cache", async () => {
    serveLogoAsPng();
    const get = await route();
    const response = await get("eng/recipes/nothing.jpg");
    looked.entity.mockResolvedValue(null);
    const unknown = await get("eng/furniture/nothing.jpg");
    expect(response.status).toBe(200);
    expect(unknown.status).toBe(200);
    expect(unknown.headers.get("cache-control")).toBe("public, max-age=300, s-maxage=600");
    expect(requested).toContain(`${ICONS}/og/1/pages/home.jpg`);
  });

  it("picks the art of a guide or a news item from what it has", async () => {
    const lead = `${ICONS}/guides/beginner-guide/plaza.webp`;
    const pages: [string, string][] = [
      ["eng/guides/beginner-guide.jpg", lead],
      ["eng/guides/house-upgrades.jpg", "/voyage/islet-"],
      ["eng/guides/farming.jpg", "/og/1/pages/farming.jpg"],
      ["eng/news/launch.jpg", "/og/1/pages/news-item.jpg"],
    ];
    looked.news.mockResolvedValue({ title: { eng: "Petit Planet is out: launched" }, summary: {}, officialTitle: "x" });
    looked.guide.mockImplementation(async (slug: string) => ({
      slug,
      name: { eng: "Petit Planet Beginner Guide: Day 1" },
      description: {},
      notes: { eng: slug === "beginner-guide" ? `![Plaza](${lead})` : "Plain text" },
    }));
    const get = await route();
    for (const [path, art] of pages) {
      requested.length = 0;
      expect((await get(path)).status).toBe(200);
      expect(requested.some((url) => url.includes(art)), path).toBe(true);
    }
  });

  it("sends requests over the limit to the stored picture and never fails", async () => {
    let release = () => undefined as void;
    const held = new Promise<void>((resolve) => (release = resolve));
    looked.entity.mockImplementation(async (kind: string) => {
      await held;
      return kind === "recipe" ? recipe : null;
    });
    const get = await route();
    const asked = Array.from({ length: 24 }, (_, at) => get(`eng/recipes/dish-${at}.jpg`));
    const quick = await Promise.race(asked.slice(10));
    expect(quick.status).toBe(302);
    expect(quick.headers.get("location")).toBe(`${ICONS}/share.jpg`);
    expect(quick.headers.get("cache-control")).toBe("public, max-age=60, s-maxage=60");
    expect(looked.entity).toHaveBeenCalledTimes(2);
    release();
    const statuses = (await Promise.all(asked)).map((response) => response.status);
    expect(statuses.filter((status) => status === 200)).toHaveLength(10);
    expect(statuses.filter((status) => status === 302)).toHaveLength(14);
  });

  it("draws the art once for all languages and changes only the name", async () => {
    vi.stubEnv("NODE_ENV", "production");
    serveLogoAsPng();
    const get = await route();
    const cards = [];
    for (const locale of ["eng", "deu", "fra"]) cards.push(Buffer.from(await (await get(`${locale}/recipes/stew.jpg`)).arrayBuffer()));
    expect(new Set(cards.map((bytes) => bytes.toString("base64"))).size).toBe(3);
    expect(requested.filter((url) => url.endsWith("/backdrops/kitchen.jpg"))).toHaveLength(1);
    expect(requested.filter((url) => url.includes("1_stew"))).toHaveLength(1);
  });
});
