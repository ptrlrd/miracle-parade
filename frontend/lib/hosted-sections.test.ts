import { describe, expect, it } from "vitest";
import type { DataMention, DataTable } from "./data-tables";
import { hostedMentions, withoutPlannerRepeats } from "./hosted-sections";

const table = (ids: string[]): DataTable => ({
  title: { eng: "Neighbor services" } as never,
  sections: ids.map((id) => ({ id, title: { eng: id } as never, columns: [], rows: [{ drink: { eng: id } as never }] })),
});

describe("hostedMentions", () => {
  it("builds mentions for the sections an entity hosts", async () => {
    const found = await hostedMentions("neighbor.14", async () => table(["cafe-untamed", "giftarium"]), []);
    expect(found.map((mention) => `${mention.key}/${mention.section.id}`)).toEqual([
      "neighbor-services/cafe-untamed",
    ]);
    expect(found[0].rows).toHaveLength(1);
  });

  it("skips sections already present and unknown entities", async () => {
    const present = [{ key: "neighbor-services", section: { id: "cafe-untamed" } }] as DataMention[];
    expect(await hostedMentions("neighbor.14", async () => table(["cafe-untamed"]), present)).toEqual([]);
    expect(await hostedMentions("neighbor.3", async () => table(["cafe-untamed"]), [])).toEqual([]);
  });

  it("survives a missing table", async () => {
    expect(await hostedMentions("neighbor.1017", async () => null, [])).toEqual([]);
  });
});

describe("withoutPlannerRepeats", () => {
  const row = (weak?: object) => ({ key: "neighbor-planner", section: { id: "neighbors" }, rows: [weak ? { weak } : {}] }) as never;
  it("keeps the planner row only when it adds a weak skill", () => {
    expect(withoutPlannerRepeats([row({ eng: "Fishing" })])).toHaveLength(1);
    expect(withoutPlannerRepeats([row()])).toHaveLength(0);
  });
});
