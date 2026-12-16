import { describe, expect, it } from "vitest";
import { UNINSTALL_FEEDBACK_PATH } from "@/lib/editor-api";
import { STUDIO_CARDS_PATH } from "@/lib/studio-share";

describe("paths the site's nginx sends to the backend", () => {
  it("keeps the uninstall survey under /api/editor/", () => {
    expect(UNINSTALL_FEEDBACK_PATH.startsWith("/api/editor/")).toBe(true);
  });

  it("keeps studio share cards under /api/editor/", () => {
    expect(STUDIO_CARDS_PATH.startsWith("/api/editor/")).toBe(true);
  });
});
