import { describe, expect, it } from "vitest";
import { KEEPALIVE_BYTES, bodyBytes, fitsKeepalive, holdKeepalive } from "@/lib/keepalive";

const BROWSER_LIMIT = 64 * 1024;

describe("requests that outlive the page", () => {
  it("stays under what browsers accept", () => {
    expect(KEEPALIVE_BYTES).toBeLessThan(BROWSER_LIMIT);
  });

  it("counts bytes, not characters", () => {
    expect(bodyBytes("abc")).toBe(3);
    expect(bodyBytes("星の子")).toBe(9);
    const body = "星".repeat(KEEPALIVE_BYTES / 2);
    expect(body.length).toBeLessThan(KEEPALIVE_BYTES);
    expect(holdKeepalive(body)).toBeNull();
  });

  it("decides at the edge of the budget", () => {
    expect(fitsKeepalive(KEEPALIVE_BYTES, 0)).toBe(true);
    expect(fitsKeepalive(KEEPALIVE_BYTES + 1, 0)).toBe(false);
    expect(fitsKeepalive(1, KEEPALIVE_BYTES)).toBe(false);
  });

  it("shares the budget between requests in flight and gives it back once", () => {
    const first = holdKeepalive("a".repeat(KEEPALIVE_BYTES - 10));
    expect(first).not.toBeNull();
    expect(holdKeepalive("b".repeat(11))).toBeNull();
    const second = holdKeepalive("b".repeat(10));
    expect(second).not.toBeNull();
    first?.();
    first?.();
    expect(holdKeepalive("c".repeat(KEEPALIVE_BYTES))).toBeNull();
    second?.();
    const all = holdKeepalive("c".repeat(KEEPALIVE_BYTES));
    expect(all).not.toBeNull();
    all?.();
  });
});
