import { describe, expect, it } from "vitest";
import { buttonClasses } from "./Button";

describe("buttonClasses", () => {
  it("keeps small buttons at 31px", () => {
    const classes = buttonClasses({ size: "sm" }).split(" ");
    expect(classes).toContain("min-h-[31px]");
  });

  it("makes touch buttons 44px on phones with a single minimum height below sm", () => {
    const classes = buttonClasses({ size: "touch" }).split(" ");
    expect(classes).toContain("min-h-11");
    expect(classes).toContain("sm:min-h-[31px]");
    expect(classes).not.toContain("min-h-[31px]");
  });
});
