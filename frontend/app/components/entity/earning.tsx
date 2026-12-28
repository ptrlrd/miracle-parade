import type { Messages } from "@/i18n/messages";
import type { Voice } from "@/i18n/voices";
import { listEntities } from "@/lib/api";
import { DAILY_TABLE } from "@/lib/daily-footprints";
import { getDataTable } from "@/lib/data-tables";
import { mingleRange, oneTimeMilestones } from "@/lib/earning";
import { entityHref } from "@/lib/entity-links";
import type { EarnRow } from "./EarnRows";
import { Spoken } from "./Spoken";

const BAZAAR_JELLY = "bazaar-jelly";
const TICKET = "hat-trick-magic-ticket";
const PRIZE_KIOSK = "galactic-bazaar-prize-kiosk";
const MINGLE_TASKS = "/dailies#tasks-mingle";
const ONE_TIME_TASKS = "/dailies#tasks-bazaar-first-tasks";
const BEAT_BOOGIE = "/beat-boogie";

export interface Earning {
  limited: boolean;
  rows: EarnRow[];
}

export async function earning(
  currency: { slug: string; name: { eng?: string } },
  say: (...keys: string[]) => Voice,
): Promise<Earning | null> {
  if (currency.slug !== BAZAAR_JELLY && currency.slug !== TICKET) return null;
  const [neighbors, shops, table] = await Promise.all([
    listEntities("neighbor").catch(() => []),
    listEntities("shop").catch(() => []),
    getDataTable(DAILY_TABLE).catch(() => null),
  ]);
  const pageOf = (slug: string): string | null => {
    const page = [...neighbors, ...shops].find((each) => each.slug === slug);
    return page ? entityHref(page) : null;
  };
  const text = (key: keyof Messages["earn"], values?: Record<string, string | number>) => {
    const voice = say(`earn.${key}`);
    return <Spoken locale={voice.locale}>{voice.t(`earn.${key}`, values)}</Spoken>;
  };
  const english = currency.name.eng ?? "";
  const milestones = oneTimeMilestones(table, english);
  const total = milestones.reduce((sum, each) => sum + each.amount, 0);
  const [first, second] = milestones;
  const oneTime = (key: "oneTimeJelly" | "oneTimeTicket"): EarnRow[] =>
    milestones.length === 2
      ? [
          {
            key: "one-time",
            name: text("oneTime"),
            href: ONE_TIME_TASKS,
            facts: text(key, { first: first.count, second: second.count, count: first.amount, more: second.amount }),
            end: text("oneTimePays", { total }),
          },
        ]
      : [];
  if (currency.slug === TICKET) {
    return {
      limited: false,
      rows: [
        { key: "kiosk", name: text("kiosk"), href: pageOf(PRIZE_KIOSK), facts: text("kioskHow"), end: text("kioskPays") },
        { key: "wheel", name: text("wheel"), href: pageOf("civilla"), facts: text("wheelHow"), end: text("wheelPays") },
        ...oneTime("oneTimeTicket"),
      ],
    };
  }
  const range = mingleRange(table, english);
  return {
    limited: true,
    rows: [
      { key: "beat-boogie", name: text("beatBoogie"), href: BEAT_BOOGIE, facts: text("beatBoogieHow"), end: text("beatBoogiePays") },
      { key: "interviews", name: text("interviews"), href: pageOf("goodman"), facts: text("interviewsHow") },
      { key: "storytime", name: text("storytime"), href: pageOf("riffe"), facts: text("storytimeHow") },
      {
        key: "mingle",
        name: text("mingle"),
        href: MINGLE_TASKS,
        facts: text("mingleHow"),
        ...(range ? { end: text("minglePays", { ...range }) } : {}),
      },
      ...oneTime("oneTimeJelly"),
    ],
  };
}
