import { describe, expect, it } from "vitest";
import { countingAllowed } from "./pulse";

describe("anonymous usage counts", () => {
  it("are off for anyone who declined analytics or sends a privacy signal", () => {
    expect(countingAllowed(null, {})).toBe(true);
    expect(countingAllowed("yes", {})).toBe(true);
    expect(countingAllowed("no", {})).toBe(false);
    expect(countingAllowed(null, { globalPrivacyControl: true })).toBe(false);
    expect(countingAllowed("yes", { doNotTrack: "1" })).toBe(false);
    expect(countingAllowed(null, { doNotTrack: "0" })).toBe(true);
  });
});
