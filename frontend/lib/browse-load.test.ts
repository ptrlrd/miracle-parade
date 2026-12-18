import { describe, expect, it } from "vitest";
import { parseIndexFile } from "./browse-load";

describe("parseIndexFile", () => {
  it("accepts a browsable section in a known locale", () => {
    expect(parseIndexFile("gallery.eng.json")).toEqual({ segment: "gallery", locale: "eng" });
    expect(parseIndexFile("furniture-sets.jpn.json")).toEqual({ segment: "furniture-sets", locale: "jpn" });
  });

  it("refuses anything else", () => {
    for (const file of [
      "gallery.xxx.json",
      "gallery.eng",
      "gallery.eng.json.map",
      "unknown.eng.json",
      "../gallery.eng.json",
      "gallery.eng.json/../x",
      "Gallery.eng.json",
      "",
    ]) {
      expect(parseIndexFile(file), file).toBeNull();
    }
  });
});
