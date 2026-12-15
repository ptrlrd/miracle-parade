import { describe, expect, it } from "vitest";
import { UNINSTALL_FEEDBACK_PATH } from "@/lib/editor-api";

describe("paths the site's nginx sends to the backend", () => {
  it("keeps the uninstall survey under /api/editor/", () => {
    expect(UNINSTALL_FEEDBACK_PATH.startsWith("/api/editor/")).toBe(true);
  });
});
