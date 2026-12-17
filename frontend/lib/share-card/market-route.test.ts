import { afterEach, describe, expect, it, vi } from "vitest";
import { GET } from "@/app/og/[...path]/route";

const call = (path: string[]) =>
  GET(new Request("http://localhost/og/x"), { params: Promise.resolve({ path }) });

describe("market card route", () => {
  it("answers 404 for a bad id", async () => {
    expect((await call(["market", "nope.png"])).status).toBe(404);
    expect((await call(["market", "nope-tall.png"])).status).toBe(404);
    expect((await call(["market", "3f2c1d4e-0000-4000-8000-000000000001"])).status).toBe(404);
  });

  afterEach(() => {
    vi.unstubAllGlobals();
    vi.unstubAllEnvs();
  });

  it("answers 404 when the listing is unknown, in both shapes", async () => {
    vi.stubEnv("MP_API_URL", "http://backend.test");
    vi.stubGlobal("fetch", async () => new Response("{}", { status: 404 }));
    expect((await call(["market", "3f2c1d4e-0000-4000-8000-000000000001.png"])).status).toBe(404);
    expect((await call(["market", "3f2c1d4e-0000-4000-8000-000000000001-tall.png"])).status).toBe(404);
  });

  it("answers 404 for a bad or unknown passport token", async () => {
    expect((await call(["passport", "short.png"])).status).toBe(404);
    vi.stubEnv("MP_API_URL", "http://backend.test");
    vi.stubGlobal("fetch", async () => new Response("{}", { status: 404 }));
    expect((await call(["passport", "Zk3-9_aBcdEfGhIjKlMnOp.png"])).status).toBe(404);
    expect((await call(["passport", "Zk3-9_aBcdEfGhIjKlMnOp-tall.png"])).status).toBe(404);
  });
});
