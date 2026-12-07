import { describe, expect, it } from "vitest";
import { redeemCodes, redeemUrl } from "./redeem-codes";

describe("redeem codes", () => {
  it("reads each code once from the guide's links, in order", () => {
    const text = [
      "- [PTPL1204](https://planet.hoyoverse.com/en-us/redeem?code=PTPL1204)",
      "- [cozy](https://planet.hoyoverse.com/en-us/redeem?code=ptpl1204cozy)",
      "- [PTPL1204](https://planet.hoyoverse.com/ja-jp/redeem?code=PTPL1204)",
      "No link here: PTPL9999",
    ].join("\n");
    expect(redeemCodes(text)).toEqual(["PTPL1204", "PTPL1204COZY"]);
  });

  it("links to the official page in the reader's language", () => {
    expect(redeemUrl("PTPL1204", "eng")).toBe("https://planet.hoyoverse.com/en-us/redeem?code=PTPL1204");
    expect(redeemUrl("PTPL1204", "jpn")).toBe("https://planet.hoyoverse.com/ja-jp/redeem?code=PTPL1204");
  });

  it("links to the English page for a language with no page of its own listed", () => {
    expect(redeemUrl("PTPL1204", "kor")).toBe("https://planet.hoyoverse.com/en-us/redeem?code=PTPL1204");
  });
});
