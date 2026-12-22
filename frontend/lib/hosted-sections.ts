import type { DataMention, DataTable } from "@/lib/data-tables";

export interface HostedSection {
  table: string;
  section: string;
  intro?: boolean;
}

export const HOSTED_SECTIONS: Readonly<Record<string, readonly HostedSection[]>> = {
  "neighbor.1008": [
    { table: "neighbor-services", section: "stone-guessing" },
    { table: "neighbor-services", section: "stone-cracking" },
    { table: "neighbor-services", section: "stone-gems" },
  ],
  "neighbor.14": [{ table: "neighbor-services", section: "cafe-untamed" }],
  "neighbor.7": [{ table: "neighbor-services", section: "giftarium" }],
  "neighbor.1017": [
    { table: "traffic-quiz", section: "questions", intro: true },
    { table: "traffic-quiz", section: "prizes" },
  ],
};

export async function hostedMentions(
  entityId: string,
  load: (key: string) => Promise<DataTable | null>,
  present: readonly DataMention[],
): Promise<DataMention[]> {
  const wanted = (HOSTED_SECTIONS[entityId] ?? []).filter(
    (hosted) =>
      !present.some((mention) => mention.key === hosted.table && mention.section.id === hosted.section),
  );
  const tables = new Map(
    await Promise.all(
      [...new Set(wanted.map((hosted) => hosted.table))].map(
        async (key) => [key, await load(key)] as const,
      ),
    ),
  );
  return wanted.flatMap((hosted) => {
    const table = tables.get(hosted.table);
    const section = table?.sections.find((candidate) => candidate.id === hosted.section);
    return table && section
      ? [
          {
            key: hosted.table,
            title: table.title,
            section: { id: section.id, title: section.title, columns: section.columns },
            rows: section.rows,
            ...(hosted.intro && table.intro ? { intro: table.intro } : {}),
          },
        ]
      : [];
  });
}

export function withoutPlannerRepeats(mentions: readonly DataMention[]): DataMention[] {
  return mentions.filter(
    (mention) =>
      mention.key !== "neighbor-planner" ||
      mention.section.id !== "neighbors" ||
      mention.rows.some((row) => typeof row.weak === "object" && row.weak !== null && !Array.isArray(row.weak)),
  );
}
