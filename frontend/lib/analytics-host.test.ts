import { describe, expect, it } from "vitest";
import { isProductionHost } from "./analytics-host";

describe("isProductionHost", () => {
  it("accepts the production host only", () => {
    expect(isProductionHost("miracleparade.com")).toBe(true);
  });

  it("refuses local, IP and preview hosts", () => {
    for (const host of [
      "localhost",
      "127.0.0.1",
      "0.0.0.0",
      "192.168.1.20",
      "[::1]",
      "www.miracleparade.com",
      "miracleparade.com.evil.example",
      "evilmiracleparade.com",
      "preview-123.miracleparade.com",
      "miracleparade.vercel.app",
      "",
    ]) {
      expect(isProductionHost(host), host).toBe(false);
    }
  });
});
