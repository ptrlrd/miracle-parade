import { describe, expect, it } from "vitest";
import { passportPanelView } from "./passport-gate";

const base = { playerEmpty: true, serverHasPassport: false, profileSynced: true, stateTried: true };

describe("passport panel view", () => {
  it("shows the card for a server passport even when the local profile is empty", () => {
    expect(passportPanelView({ ...base, serverHasPassport: true, profileSynced: false, stateTried: false })).toBe("card");
  });

  it("shows the card when the local profile has details", () => {
    expect(passportPanelView({ ...base, playerEmpty: false })).toBe("card");
  });

  it("waits while the profile sync or the passport request is pending", () => {
    expect(passportPanelView({ ...base, profileSynced: false })).toBe("loading");
    expect(passportPanelView({ ...base, stateTried: false })).toBe("loading");
  });

  it("shows the empty state only when everything settled and there is nothing", () => {
    expect(passportPanelView(base)).toBe("empty");
  });
});
