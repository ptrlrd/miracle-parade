import type { NextRequest } from "next/server";
import { expect, it, vi } from "vitest";

const resolveRefs = vi.hoisted(() => vi.fn<(refs: { id: string }[]) => Promise<never[]>>(async () => []));
vi.mock("@/lib/api", () => ({ resolveRefs }));

const { POST } = await import("./route");

it("never asks the backend about an id with a control character", async () => {
  const ids = ["critter.koi", "critter.a\u0000b", "critter.\u009f"];
  const request = new Request("http://site.test/api/found", { method: "POST", body: JSON.stringify({ ids }) });
  const answer = await POST(request as NextRequest);
  expect(answer.status).toBe(200);
  expect(resolveRefs.mock.calls.flat(2).map((ref) => ref.id)).toEqual(["critter.koi"]);
});
