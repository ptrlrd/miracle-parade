import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import eng from "@/messages/eng.json";
import { ApiError } from "./editor-api";
import {
  canResume,
  CONSENT_VERSION,
  consentGiven,
  FEATURE_STATUSES,
  featureChosen,
  LINK_SOURCES,
  NO_CHOICES,
  nothingRuns,
  NOTIFY_LEVELS,
  OUTCOMES,
  pollDelay,
  PROBLEM_STATUSES,
  problemsOf,
  reasonOf,
  REASONS,
  RESUMABLE,
  shownInSettings,
  stageOf,
  type HoyolabJob,
  type HoyolabLink,
  type HoyolabStatus,
} from "./hoyolab";

const service = (name: string) =>
  readFileSync(new URL(`../../backend/app/services/${name}.py`, import.meta.url), "utf8");
const STATES = service("hoyolab_states");
const LINKS = service("hoyolab_links");
const DISCORD_CONSENT = service("hoyolab_consent");
const COOKIES = service("hoyolab_cookies");
const words = eng.hoyolab;

function members(name: string): Record<string, string> {
  const body = new RegExp(`class ${name}\\(StrEnum\\):\\n((?: {4}\\w+ = "\\w+"\\n)+)`).exec(STATES)?.[1] ?? "";
  return Object.fromEntries([...body.matchAll(/(\w+) = "(\w+)"/g)].map(([, key, value]) => [key, value]));
}

function job(change: Partial<HoyolabJob> = {}): HoyolabJob {
  return {
    id: "job-1",
    kind: "verify",
    source: "site",
    code: null,
    state: "queued",
    result: null,
    createdAt: "2026-12-26T18:00:00+00:00",
    finishedAt: null,
    ...change,
  };
}

function link(change: Partial<HoyolabLink> = {}): HoyolabLink {
  return {
    gameUid: "1700000001",
    region: "prod_test",
    source: "site",
    consentVersion: 1,
    linkedAt: "2026-12-26T18:00:00+00:00",
    notify: "problems",
    pausedUntil: null,
    manualRunsLeft: 3,
    checkin: { auto: true, status: "active", doneToday: false, skippedToday: false, lastDay: null, nextAt: null },
    redeem: { auto: false, status: "active", hasCookies: true, codes: [] },
    problems: [],
    jobs: [],
    ...change,
  };
}

const WORKER = { online: true, pausedUntil: null, full: [], resetsAt: "2026-12-28T16:00:00+00:00" };

function status(change: Partial<HoyolabStatus> = {}): HoyolabStatus {
  return { available: true, consentVersion: 1, worker: WORKER, link: null, ...change };
}

const PENDING = {
  gameUid: null,
  checkin: { auto: true, status: "pending", doneToday: false, skippedToday: false, lastDay: null, nextAt: null },
  redeem: { auto: false, status: "pending", hasCookies: true, codes: [] },
};

describe("every word the server can send has a message", () => {
  it("covers job results and skips", () => {
    const sent = [...Object.values(members("Result")), ...Object.values(members("Skipped"))];
    expect(sent.length).toBeGreaterThan(20);
    expect([...OUTCOMES].sort()).toEqual([...new Set(sent)].sort());
    expect(Object.keys(words.outcome.other).sort()).toEqual([...OUTCOMES].sort());
  });

  it("covers feature statuses, for each feature and for the whole link", () => {
    const sent = Object.values(members("FeatureStatus"));
    expect([...FEATURE_STATUSES].sort()).toEqual(sent.sort());
    expect(Object.keys(words.status).sort()).toEqual(sent);
    for (const scope of ["link", "checkin", "redeem"] as const) {
      expect(Object.keys(words.problem[scope]).sort()).toEqual([...PROBLEM_STATUSES].sort());
    }
  });

  it("covers every reason for a refusal", () => {
    const given = [...LINKS.matchAll(/HoyolabRefusal\(\s*\d+,\s*(\w+|"\w+")/g)].map(([, reason]) => reason);
    const refusals = given.filter((reason) => reason.startsWith('"')).map((reason) => reason.slice(1, -1));
    expect(refusals.length).toBeGreaterThan(10);
    expect(given.filter((reason) => !reason.startsWith('"')).sort()).toEqual(["reason", "status"]);
    const table = /COOKIE_MESSAGES = \{\n([\s\S]*?)\n\}/.exec(LINKS)?.[1] ?? "";
    const cookieReasons = [...table.matchAll(/^ {4}"(\w+)":/gm)].map(([, reason]) => reason);
    const thrown = [...COOKIES.matchAll(/CookieError\("(\w+)"\)/g)].map(([, reason]) => reason);
    expect(thrown.length).toBeGreaterThan(3);
    const known: readonly string[] = REASONS;
    expect([...refusals, ...cookieReasons, ...thrown].filter((reason) => !known.includes(reason))).toEqual([]);
    expect(Object.keys(words.reason).sort()).toEqual([...REASONS].sort());
  });

  it("offers Resume for the same statuses as the server", () => {
    const names = /RESUMABLE = frozenset\(\s*\{([^}]*)\}/.exec(STATES)?.[1] ?? "";
    const statuses = members("FeatureStatus");
    const sent = [...names.matchAll(/FeatureStatus\.(\w+)/g)].map(([, name]) => statuses[name]);
    expect(sent.length).toBeGreaterThan(0);
    expect([...RESUMABLE].sort()).toEqual(sent.sort());
  });

  it("knows where a link can be made", () => {
    expect([...LINK_SOURCES].sort()).toEqual(Object.values(members("LinkSource")).sort());
    expect(Object.keys(words.linked.source).sort()).toEqual([...LINK_SOURCES].sort());
  });

  it("knows the notify levels", () => {
    expect([...NOTIFY_LEVELS].sort()).toEqual(Object.values(members("Notify")).sort());
  });
});

describe("the consent text", () => {
  const digest = (text: string) => createHash("sha256").update(text).digest("hex");
  const quoted = [...DISCORD_CONSENT.matchAll(/"((?:[^"\\]|\\.)*)"(,?)/g)];
  const inDiscord = quoted
    .slice(0, -1)
    .map(([, text, end]) => text + (end && "\n"))
    .join("");

  it("exists for the site and for Discord, and both are reviewed whenever a word of either changes", () => {
    const { title, intro, store, power, risk, stopping, fans, understood, ownAccount } = words.consent;
    const onSite = [title, intro, store, power, risk, stopping, fans, understood, ownAccount].join("\n");
    const discordVersion = Number(/^DISCORD_CONSENT_VERSION = (\d+)$/m.exec(DISCORD_CONSENT)?.[1]);
    expect({
      site: { version: CONSENT_VERSION, digest: digest(onSite) },
      discord: { version: discordVersion, digest: digest(inDiscord) },
    }).toEqual({
      site: { version: 1, digest: "2d836489c2fce331508e9f604e32cb921fd2ba698edf114b42f7bcbd0c8f2d05" },
      discord: { version: 1, digest: "b963994418278c0474e381880a905592ac6539adb35f55d80e7943a03355806e" },
    });
  });

  it("states the same risk word for word in both places", () => {
    expect(inDiscord).toContain(words.consent.risk.replace(/<\/?b>/g, "**"));
    expect(inDiscord).toContain(words.consent.fans);
  });

  it("has the version the server asks for", () => {
    expect(LINKS).toContain(`\nCONSENT_VERSION = ${CONSENT_VERSION}\n`);
  });

  it("counts as given only with both boxes ticked", () => {
    expect(consentGiven(NO_CHOICES)).toBe(false);
    expect(consentGiven({ ...NO_CHOICES, understood: true })).toBe(false);
    expect(consentGiven({ ...NO_CHOICES, ownAccount: true })).toBe(false);
    expect(consentGiven({ ...NO_CHOICES, understood: true, ownAccount: true })).toBe(true);
    expect(NO_CHOICES).toMatchObject({ autoCheckin: false, autoRedeem: false });
  });
});

describe("what runs", () => {
  it("needs at least one feature to link", () => {
    expect(featureChosen(NO_CHOICES)).toBe(false);
    expect(featureChosen({ ...NO_CHOICES, autoCheckin: true })).toBe(true);
    expect(featureChosen({ ...NO_CHOICES, autoRedeem: true })).toBe(true);
  });

  it("is nothing once both are off", () => {
    const off = { checkin: { ...link().checkin, auto: false } };
    expect(nothingRuns(link(off))).toBe(true);
    expect(nothingRuns(link())).toBe(false);
    expect(nothingRuns(link({ ...off, redeem: { ...link().redeem, auto: true } }))).toBe(false);
  });
});

describe("which screen shows", () => {
  it.each([
    ["the form for someone who may link", status(), "form"],
    ["not available for everyone else", status({ available: false }), "closed"],
    ["the check while its job waits", status({ link: link({ ...PENDING, jobs: [job()] }) }), "checking"],
    ["the shared limit once the check is put off", status({ link: link({ ...PENDING, jobs: [job({ result: "shared_limit" })] }) }), "limited"],
    ["the player's own limit the same way", status({ link: link({ ...PENDING, jobs: [job({ result: "daily_limit" })] }) }), "limited"],
    ["the shared limit before the check was looked at", status({ worker: { ...WORKER, full: ["link"] }, link: link({ ...PENDING, jobs: [job()] }) }), "limited"],
    ["the check while only codes are full", status({ worker: { ...WORKER, full: ["redeem"] }, link: link({ ...PENDING, jobs: [job()] }) }), "checking"],
    ["a retry once the check gave up", status({ link: link({ ...PENDING, jobs: [job({ state: "failed" })] }) }), "unreached"],
    ["the link when it is checked", status({ link: link() }), "linked"],
    ["the link when the check found a problem", status({ link: link({ gameUid: null, checkin: { ...PENDING.checkin, status: "captcha" }, redeem: { ...PENDING.redeem, status: "captcha" } }) }), "linked"],
    ["the link when its terms changed before the check ran", status({ link: link({ gameUid: null, checkin: { ...PENDING.checkin, status: "consent_outdated" }, redeem: { ...PENDING.redeem, status: "consent_outdated" }, jobs: [job()] }) }), "linked"],
    ["only unlinking once access is gone", status({ available: false, link: link() }), "stopped"],
  ])("%s", (_name, given, stage) => {
    expect(stageOf(given)).toBe(stage);
  });

  it("puts the settings row there only with access or a link to manage", () => {
    expect(shownInSettings(null)).toBe(false);
    expect(shownInSettings(status({ available: false }))).toBe(false);
    expect(shownInSettings(status())).toBe(true);
    expect(shownInSettings(status({ available: false, link: link() }))).toBe(true);
  });
});

describe("problems", () => {
  it("speak of the whole link before an account is found, and of one feature after", () => {
    const early = link({ gameUid: null, checkin: { ...PENDING.checkin, status: "no_cookies" } });
    expect(problemsOf(early)).toEqual([{ scope: "link", status: "no_cookies" }]);
    const later = link({ problems: [{ feature: "redeem", status: "captcha" }] });
    expect(problemsOf(later)).toEqual([{ scope: "redeem", status: "captcha" }]);
  });

  it("take the server's word when it already names the whole link", () => {
    const early = link({ ...PENDING, problems: [{ feature: "link", status: "linked_elsewhere" }] });
    expect(problemsOf(early)).toEqual([{ scope: "link", status: "linked_elsewhere" }]);
    const outdated = link({ problems: [{ feature: "link", status: "consent_outdated" }] });
    expect(problemsOf(outdated)).toEqual([{ scope: "link", status: "consent_outdated" }]);
  });

  it("speak once when an older server names each feature of a link without an account", () => {
    const checkin = { ...PENDING.checkin, status: "captcha" };
    const both = [
      { feature: "checkin" as const, status: "captcha" },
      { feature: "redeem" as const, status: "captcha" },
    ];
    expect(problemsOf(link({ gameUid: null, checkin, problems: both }))).toEqual([{ scope: "link", status: "captcha" }]);
  });

  it("can be resumed after a captcha, but not after rejected cookies", () => {
    expect(canResume([{ scope: "checkin", status: "captcha" }])).toBe(true);
    expect(canResume([{ scope: "checkin", status: "cookies_rejected" }])).toBe(false);
    expect(canResume([{ scope: "link", status: "linked_elsewhere" }])).toBe(false);
    expect(canResume([{ scope: "link", status: "consent_outdated" }])).toBe(false);
    expect(canResume([{ scope: "link", status: "stopped_too_often" }])).toBe(false);
  });
});

describe("refusals", () => {
  it("go by the reason and never by the English text", () => {
    expect(reasonOf(new ApiError(429, "English", undefined, "daily_limit"))).toBe("daily_limit");
    expect(reasonOf(new ApiError(409, "English", undefined, "brand_new"))).toBe("failed");
    expect(reasonOf(new ApiError(429, "English"))).toBe("too_many");
    expect(reasonOf(new ApiError(401, "English"))).toBe("signed_out");
    expect(reasonOf(new TypeError("offline"))).toBe("failed");
  });
});

describe("asking for progress", () => {
  const busy = link({ jobs: [job({ kind: "checkin" })] });

  it("stops when nothing the player started is waiting", () => {
    expect(pollDelay(status(), 0)).toBeNull();
    expect(pollDelay(status({ link: link({ jobs: [job({ state: "done" })] }) }), 0)).toBeNull();
    expect(pollDelay(status({ link: link({ jobs: [job({ kind: "redeem", source: "auto" })] }) }), 0)).toBeNull();
  });

  it("asks only now and then while the check waits for the next day", () => {
    const limited = link({ ...PENDING, jobs: [job({ result: "shared_limit" })] });
    expect(pollDelay(status({ link: limited }), 0)).toBeGreaterThanOrEqual(60_000);
  });

  it("slows down after a minute, and more while nothing can run", () => {
    const quick = pollDelay(status({ link: busy }), 0)!;
    const calm = pollDelay(status({ link: busy }), 60_000)!;
    const idle = pollDelay(status({ link: busy, worker: { ...WORKER, online: false } }), 0)!;
    expect(quick).toBeLessThan(calm);
    expect(calm).toBeLessThan(idle);
  });
});
