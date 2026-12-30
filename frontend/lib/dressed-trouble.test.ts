import { describe, expect, it } from "vitest";
import { NO_TROUBLE, inTrouble, stageTrouble, type StageEvent } from "./dressed";

const after = (...events: StageEvent[]) => events.reduce(stageTrouble, NO_TROUBLE);

describe("whether a character stage shows its notice", () => {
  it("starts with nothing wrong, as it does again after it is mounted anew", () => {
    expect(inTrouble(NO_TROUBLE)).toBe(false);
  });

  it("shows the notice once an outfit was refused", () => {
    expect(inTrouble(after("refused"))).toBe(true);
  });

  it("clears a refusal when a later outfit comes fully covered", () => {
    expect(inTrouble(after("refused", "covered"))).toBe(false);
    expect(inTrouble(after("refused", "refused", "covered"))).toBe(false);
  });

  it("shows the notice again when the next outfit is refused too", () => {
    expect(inTrouble(after("refused", "covered", "refused"))).toBe(true);
  });

  it("clears the long wait when the slow piece arrives after all", () => {
    expect(inTrouble(after("late"))).toBe(true);
    expect(inTrouble(after("late", "covered"))).toBe(false);
    expect(inTrouble(after("late", "refused", "covered"))).toBe(false);
  });

  it("keeps a stage that could not be built unavailable whatever arrives", () => {
    expect(inTrouble(after("broken", "covered"))).toBe(true);
    expect(after("broken", "refused", "covered")).toEqual({ broken: true, refused: false, late: false });
  });

  it("hands back the same state when nothing changes, so nothing is drawn again", () => {
    const fine = after("covered");
    expect(fine).toBe(NO_TROUBLE);
    const refused = after("refused");
    expect(stageTrouble(refused, "refused")).toBe(refused);
  });
});
