import { describe, expect, it } from "vitest";
import { isTrustedPictureUrl } from "./hosts";

describe("isTrustedPictureUrl", () => {
  it("accepts the site, the image host and the uploads host", () => {
    expect(isTrustedPictureUrl("https://cdn.miracleparade.com/a.png")).toBe(true);
    expect(isTrustedPictureUrl("https://miracleparade.com/a.png")).toBe(true);
    expect(isTrustedPictureUrl("https://uploads.miracleparade.com/passport/u/1.jpg")).toBe(true);
  });

  it("rejects look-alike hosts, plain http and other sites", () => {
    expect(isTrustedPictureUrl("https://uploads.miracleparade.com.evil.test/a.png")).toBe(false);
    expect(isTrustedPictureUrl("https://evil.test/uploads.miracleparade.com/a.png")).toBe(false);
    expect(isTrustedPictureUrl("http://uploads.miracleparade.com/a.png")).toBe(false);
    expect(isTrustedPictureUrl("https://uploads.miracleparade.com@evil.test/a.png")).toBe(false);
  });
});
