import { afterEach, describe, expect, it, vi } from "vitest";
import { getSyncedUser, isSyncedFor, setSyncedUser, subscribeSyncedUser } from "./synced-user";

afterEach(() => setSyncedUser(null));

describe("synced user", () => {
  it("is ready only for the user the sync resolved for", () => {
    setSyncedUser("a");
    expect(isSyncedFor("a", getSyncedUser())).toBe(true);
    expect(isSyncedFor("b", getSyncedUser())).toBe(false);
    setSyncedUser(null);
    expect(isSyncedFor("a", getSyncedUser())).toBe(false);
    expect(isSyncedFor("a", null)).toBe(false);
    expect(isSyncedFor(null, null)).toBe(false);
    expect(isSyncedFor("a", "b")).toBe(false);
    expect(isSyncedFor("a", "a")).toBe(true);
  });

  it("notifies listeners only when the value changes", () => {
    const listener = vi.fn();
    const stop = subscribeSyncedUser(listener);
    setSyncedUser("a");
    setSyncedUser("a");
    expect(listener).toHaveBeenCalledTimes(1);
    expect(getSyncedUser()).toBe("a");
    setSyncedUser(null);
    expect(listener).toHaveBeenCalledTimes(2);
    stop();
    setSyncedUser("b");
    expect(listener).toHaveBeenCalledTimes(2);
  });
});
