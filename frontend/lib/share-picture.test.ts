import { createServer } from "node:http";
import type { AddressInfo } from "node:net";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const lives = vi.hoisted(() => [] as unknown[]);

vi.mock("next/cache", () => ({ cacheLife: (life: unknown) => lives.push(life), cacheTag: () => undefined }));
vi.mock("next-intl/server", () => {
  const t = Object.assign((key: string) => key, { markup: (key: string) => key });
  return { getTranslations: async () => t, getLocale: async () => "eng" };
});
vi.mock("@/i18n/server-format", () => ({ getSiteFormatter: async () => ({ number: String }) }));
vi.mock("@/lib/data-tables", () => ({ getDataMentions: async () => [] }));
vi.mock("@/lib/tool-skins", () => ({ baseToolOf: async () => null }));
vi.mock("@/lib/api", () => ({
  resolveRef: async () => null,
  resolveRefs: async (refs: { id: string }[]) =>
    refs.map((ref) => ({ ...ref, name: { eng: ref.id }, icon: `${CDN}/${ref.id}.webp` })),
  resolveRefsInOrder: async () => [],
}));

import { entityMetadata } from "@/app/components/entity/metadata";
import { pictureSize } from "@/lib/picture-size";
import { sharePictureUrls } from "@/lib/share-picture";
import type { Entity } from "@/types/game-data";

const CDN = "https://cdn.miracleparade.com/icons";

function png(width: number, height: number): Uint8Array<ArrayBuffer> {
  const bytes = new Uint8Array(64);
  bytes.set([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0, 0, 0, 13, 0x49, 0x48, 0x44, 0x52]);
  const view = new DataView(bytes.buffer);
  view.setUint32(16, width);
  view.setUint32(20, height);
  return bytes;
}

const fromHex = (hex: string) => new Uint8Array(hex.match(/../g)!.map((pair) => parseInt(pair, 16)));

const WEBP = {
  extended: "52494646e600000057454250565038580a000000100000003f0100b30000414c5048",
  lossy: "52494646524b00005745425056503820464b00005093009d012a4001b4003f0562a7",
  lossless: "5249464670db0000574542505650384c63db00002f3fc12c00ff272448f0ff78eb04",
};

const networkFetch = globalThis.fetch;

let served: Record<string, Uint8Array<ArrayBuffer> | "down">;

beforeEach(() => {
  served = {};
  lives.length = 0;
  vi.stubGlobal(
    "fetch",
    vi.fn(async (url: string) => {
      const body = served[url];
      if (body === "down") throw new Error("no network");
      return body ? new Response(body, { status: 206 }) : new Response("no", { status: 404 });
    }),
  );
});

afterEach(() => vi.unstubAllGlobals());

function entity(fields: Record<string, unknown>): Entity {
  return {
    id: "currency.1",
    kind: "currency",
    slug: "dough",
    catalogNo: 1,
    name: { eng: "Dough" },
    description: {},
    visibility: "public",
    ...fields,
  } as unknown as Entity;
}

describe("picture sizes read from file headers", () => {
  it("reads PNG and all three WebP encodings", () => {
    expect(pictureSize(png(256, 210))).toEqual({ width: 256, height: 210, type: "image/png" });
    for (const hex of Object.values(WEBP)) {
      expect(pictureSize(fromHex(hex))).toEqual({ width: 320, height: 180, type: "image/webp" });
    }
  });

  it("does not guess for other or cut-off files", () => {
    expect(pictureSize(new Uint8Array(0))).toBeNull();
    expect(pictureSize(png(1, 1).slice(0, 20))).toBeNull();
    expect(pictureSize(new TextEncoder().encode("<svg xmlns='http://www.w3.org/2000/svg'></svg>"))).toBeNull();
  });
});

describe("which picture a share uses", () => {
  it("prefers the full-size file over the small icon", () => {
    expect(sharePictureUrls(`${CDN}/a.webp?v=2`)).toEqual([`${CDN}/full/a.png`, `${CDN}/a.webp?v=2`]);
    expect(sharePictureUrls(`${CDN}/currency/dough.webp`)).toEqual([
      `${CDN}/currency/dough.png`,
      `${CDN}/currency/dough.webp`,
    ]);
    expect(sharePictureUrls(`${CDN}/banners/floradise.webp`)).toEqual([`${CDN}/banners/floradise.webp`]);
  });

  it("leaves out pictures a chat app could not fetch", () => {
    expect(sharePictureUrls(undefined)).toEqual([]);
    expect(sharePictureUrls("/art/kookoo.svg")).toEqual([]);
    expect(sharePictureUrls(`${CDN}/logo.svg`)).toEqual([]);
    expect(sharePictureUrls("https://elsewhere.example/a.png")).toEqual([]);
  });
});

describe("entity share metadata", () => {
  it("shares a square icon as a small card with its real size", async () => {
    served[`${CDN}/full/mors.png`] = png(210, 210);
    const meta = await entityMetadata(entity({ icon: `${CDN}/mors.webp`, name: { eng: "Mors" } }));
    const picture = { url: `${CDN}/full/mors.png`, width: 210, height: 210, type: "image/png", alt: "Mors" };
    expect(meta.openGraph?.images).toEqual([picture]);
    expect(meta.twitter).toEqual({ card: "summary", images: [picture] });
    expect(meta.alternates?.canonical).toBe("/currencies/dough");
    expect(lives).toEqual(["days"]);
  });

  it("shares a wide picture as a large card", async () => {
    served[`${CDN}/voyage/islet-1.webp`] = fromHex(WEBP.lossy) as Uint8Array<ArrayBuffer>;
    const meta = await entityMetadata(entity({ icon: `${CDN}/voyage/islet-1.webp` }));
    expect(meta.twitter).toMatchObject({ card: "summary_large_image", images: [{ width: 320, height: 180 }] });
  });

  it("falls back to the small icon when the full-size file is missing", async () => {
    served[`${CDN}/a.webp`] = fromHex(WEBP.extended) as Uint8Array<ArrayBuffer>;
    const meta = await entityMetadata(entity({ icon: `${CDN}/a.webp` }));
    expect(meta.openGraph?.images).toMatchObject([{ url: `${CDN}/a.webp` }]);
  });

  it("still shares the picture, without a made-up size, when it cannot be measured", async () => {
    served[`${CDN}/full/a.png`] = "down";
    const meta = await entityMetadata(entity({ icon: `${CDN}/a.webp` }));
    expect(meta.openGraph?.images).toEqual([{ url: `${CDN}/full/a.png`, alt: "Dough" }]);
    expect(meta.twitter).toMatchObject({ card: "summary" });
    expect(lives).toEqual([{ stale: 300, revalidate: 60, expire: 300 }]);
  });

  it("does not follow a redirect away from the picture host", async () => {
    const visited: string[] = [];
    const server = createServer((request, response) => {
      visited.push(request.url ?? "");
      if (request.url === "/moved.png") response.writeHead(302, { Location: "/target.png" }).end();
      else response.writeHead(200).end(png(256, 256));
    });
    await new Promise<void>((resolve) => server.listen(0, "127.0.0.1", resolve));
    const { port } = server.address() as AddressInfo;
    vi.stubGlobal("fetch", (_url: string, init: RequestInit) =>
      networkFetch(`http://127.0.0.1:${port}/moved.png`, init),
    );
    try {
      const meta = await entityMetadata(entity({ icon: `${CDN}/a.webp` }));
      expect(meta.openGraph?.images).toEqual([{ url: `${CDN}/full/a.png`, alt: "Dough" }]);
      expect(lives).toEqual([{ stale: 300, revalidate: 60, expire: 300 }]);
      expect(visited).toEqual(["/moved.png"]);
    } finally {
      server.closeAllConnections();
      await new Promise((resolve) => server.close(resolve));
    }
  });

  it("stops reading a large file once it has the header", async () => {
    const picture = new Uint8Array(1_000_000);
    picture.set(png(300, 200));
    let sent = 0;
    const cancelled = vi.fn();
    const body = new ReadableStream<Uint8Array>(
      {
        pull(controller) {
          controller.enqueue(picture.slice(sent, sent + 10));
          sent += 10;
          if (sent >= picture.length) controller.close();
        },
        cancel: cancelled,
      },
      { highWaterMark: 0 },
    );
    vi.stubGlobal("fetch", async () => new Response(body, { status: 200 }));
    const meta = await entityMetadata(entity({ icon: `${CDN}/a.webp` }));
    expect(meta.openGraph?.images).toMatchObject([{ width: 300, height: 200, type: "image/png" }]);
    expect(sent).toBeLessThanOrEqual(4096);
    expect(cancelled).toHaveBeenCalledOnce();
  });

  it("shares the picture without a size when the answer has no body", async () => {
    vi.stubGlobal("fetch", async () => new Response(null, { status: 200 }));
    const meta = await entityMetadata(entity({ icon: `${CDN}/a.webp` }));
    expect(meta.openGraph?.images).toEqual([{ url: `${CDN}/full/a.png`, alt: "Dough" }]);
    expect(lives).toEqual([{ stale: 300, revalidate: 60, expire: 300 }]);
  });

  it("uses the first pictured piece for a set", async () => {
    served[`${CDN}/full/clothing.7.png`] = png(256, 256);
    const meta = await entityMetadata(
      entity({ id: "outfit-set.1", kind: "outfit-set", slug: "s", pieces: [{ kind: "clothing", id: "clothing.7" }] }),
    );
    expect(meta.openGraph?.images).toMatchObject([{ url: `${CDN}/full/clothing.7.png` }]);
  });

  it("keeps the old card when an entity has no picture", async () => {
    const meta = await entityMetadata(entity({}));
    expect(meta.openGraph?.images).toMatchObject([
      { url: "https://miracleparade.com/og/eng/currencies/dough.png?v=2", width: 1200, height: 630 },
    ]);
    expect(meta.twitter).toMatchObject({ card: "summary_large_image" });
    expect(fetch).not.toHaveBeenCalled();
  });
});
