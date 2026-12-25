import { describe, expect, it } from "vitest";
import { NO_NOTES, closeNote, shownNote, withNotice, type AccountNotice } from "./sync-notes";

const after = (...notices: AccountNotice[]) => notices.reduce(withNotice, NO_NOTES);

describe("the notes about unsaved changes", () => {
  it("drops everything about one account when another one takes over", () => {
    expect(shownNote(after("refused", "waiting", "accountChanged"))).toBeNull();
    expect(shownNote(after("profileLost", "accountChanged"))).toBeNull();
  });

  it("keeps a refused part on screen until it is closed, even when the rest was saved", () => {
    const notes = after("waiting", "refused", null);
    expect(shownNote(notes)).toBe("refused");
    expect(shownNote(closeNote(notes))).toBeNull();
  });

  it("shows several one-time notes one after the other, each once", () => {
    const notes = after("changesLost", "profileLost", "changesLost");
    expect(shownNote(notes)).toBe("changesLost");
    expect(shownNote(closeNote(notes))).toBe("profileLost");
    expect(shownNote(closeNote(closeNote(notes)))).toBeNull();
  });

  it("shows what is still waiting after a lost profile change is closed", () => {
    const notes = after("accountChanged", "signedOut", "profileLost");
    expect(shownNote(notes)).toBe("profileLost");
    expect(shownNote(closeNote(notes))).toBe("signedOut");
    expect(shownNote(closeNote(closeNote(notes)))).toBeNull();
  });
});
