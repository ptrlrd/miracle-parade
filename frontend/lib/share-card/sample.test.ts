import { describe, expect, it } from "vitest";
import { readPassportCardPath } from "./market";
import { readSamplePassportPath, samplePassportPath } from "./sample";

describe("sample passport path", () => {
  it("round trips both shapes", () => {
    for (const format of ["wide", "tall"] as const) {
      const segments = samplePassportPath(format).replace(/^\/og\//, "").split("/");
      expect(readSamplePassportPath(segments)).toEqual({ format });
    }
  });

  it("is never read as a player token", () => {
    expect(readPassportCardPath(["passport", "sample.png"])).toBeNull();
    expect(readSamplePassportPath(["passport", "AbCdEfGhIjKlMnOpQr.png"])).toBeNull();
  });
});
