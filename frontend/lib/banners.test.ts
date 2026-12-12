import { describe, expect, it } from "vitest";
import {
  bannerEnd,
  linkBanners,
  officialBanner,
  parseBanners,
  scheduleEnd,
  withOfficialDates,
} from "./banners";
import {
  gameDay,
  guessServer,
  resetHourUtc,
  secondsUntilReset,
} from "./daily-reset";

const TABLE = `| Pool | What is in it | Ends |
|---|---|---|
| Cloud Waltz and Unfallen Rain | Two outfit sets | 2027-01-05 05:59 server time |
| Floradise | Themed furniture | 2027-02-24 05:29 UTC+8 |
| Not a pool | nothing | soon |`;

describe("banners", () => {
  it("reads pools and their end times from the guide's table", () => {
    const banners = parseBanners(TABLE);
    expect(banners.map((banner) => banner.name)).toEqual([
      "Cloud Waltz and Unfallen Rain",
      "Floradise",
    ]);
    expect(banners[0].utcOffset).toBeNull();
    expect(banners[1].utcOffset).toBe(8);
  });

  it("ends at server time for the chosen server, or at the stated offset", () => {
    const [waltz, floradise] = parseBanners(TABLE);
    expect(new Date(bannerEnd(waltz, "america")).toISOString()).toBe(
      "2027-01-05T10:59:59.000Z",
    );
    expect(new Date(bannerEnd(waltz, "asia")).toISOString()).toBe(
      "2027-01-04T21:59:59.000Z",
    );
    expect(new Date(bannerEnd(floradise, "america")).toISOString()).toBe(
      "2027-02-23T21:29:59.000Z",
    );
  });
});

describe("linking banners to their pool pages", () => {
  const pools = [
    {
      englishName: "Cloud Waltz",
      name: "Cloud Waltz",
      href: "/starsea-call/cloud-waltz",
      image: "cw.webp",
    },
    {
      englishName: "Unfallen Rain",
      name: "Unfallen Rain",
      href: "/starsea-call/unfallen-rain",
    },
    {
      englishName: "Floradise",
      name: "フローラダイス",
      href: "/starsea-call/floradise",
      image: "fl.webp",
    },
  ];

  it("splits a row that names two pools into one card each, keeping the end time", () => {
    const linked = linkBanners(parseBanners(TABLE), pools);
    expect(
      linked.map((banner) => [banner.name, banner.href, banner.date]),
    ).toEqual([
      ["Cloud Waltz", "/starsea-call/cloud-waltz", "2027-01-05"],
      ["Unfallen Rain", "/starsea-call/unfallen-rain", "2027-01-05"],
      ["フローラダイス", "/starsea-call/floradise", "2027-02-24"],
    ]);
    expect(linked[0].contents).toBe("");
    expect(linked[2].contents).toBe("Themed furniture");
    expect(linked[2].image).toBe("fl.webp");
  });

  it("leaves a row it cannot match as it was", () => {
    const [row] = linkBanners(parseBanners(TABLE), pools.slice(0, 1));
    expect(row.name).toBe("Cloud Waltz and Unfallen Rain");
    expect(row.href).toBeUndefined();
  });
});

describe("official pool dates", () => {
  const waltz = {
    englishName: "Cloud Waltz",
    name: "Cloud Waltz",
    href: "/starsea-call/cloud-waltz",
    schedule: {
      start: "2026-12-04",
      end: "2027-01-07T05:59:59",
      timeBasis: "server" as const,
      utcOffset: null,
      endsAt: "2027-01-07T10:59:59+00:00",
      noticeId: "167616",
      noticeUrl: "https://planet.hoyoverse.com/en-us/news?detail=167616",
    },
  };
  const floradise = {
    englishName: "Floradise",
    name: "Floradise",
    href: "/starsea-call/floradise",
    schedule: {
      ...waltz.schedule,
      end: "2027-02-24T05:29:59",
      timeBasis: "offset" as const,
      utcOffset: 8,
    },
  };

  it("turns a pool's notice dates into a home page card", () => {
    const card = officialBanner(floradise)!;
    expect([card.date, card.time, card.utcOffset]).toEqual(["2027-02-24", "05:29", 8]);
    expect(new Date(bannerEnd(card, "america")).toISOString()).toBe(
      "2027-02-23T21:29:59.000Z",
    );
    expect(officialBanner({ ...waltz, schedule: undefined })).toBeNull();
  });

  it("prefers the notice dates over the guide's table for the same pool", () => {
    const pools = [waltz, floradise, { ...waltz, englishName: "Unfallen Rain", name: "Unfallen Rain", href: "/starsea-call/unfallen-rain", schedule: undefined }];
    const merged = withOfficialDates(linkBanners(parseBanners(TABLE), pools), pools);
    expect(merged.map((banner) => [banner.name, banner.date])).toEqual([
      ["Cloud Waltz", "2027-01-07"],
      ["Floradise", "2027-02-24"],
      ["Unfallen Rain", "2027-01-05"],
    ]);
  });

  it("keeps the guide's table when no pool has dates", () => {
    const linked = linkBanners(parseBanners(TABLE), []);
    expect(withOfficialDates(linked, [])).toEqual(linked);
  });

  it("reads the end as wall time with its basis", () => {
    const server = scheduleEnd(waltz.schedule)!;
    expect(server.date.toISOString()).toBe("2027-01-07T00:00:00.000Z");
    expect([server.time, server.utcOffset]).toEqual(["05:59", null]);
    expect(scheduleEnd({ ...floradise.schedule, utcOffset: -5 })!.utcOffset).toBe("-5");
    expect(scheduleEnd(floradise.schedule)!.utcOffset).toBe("+8");
  });
});

describe("servers", () => {
  it("resets at 06:00 server time", () => {
    expect(resetHourUtc("america")).toBe(11);
    expect(resetHourUtc("europe")).toBe(5);
    expect(resetHourUtc("asia")).toBe(22);
    expect(resetHourUtc("tw")).toBe(22);
  });

  it("guesses a server from the clock offset", () => {
    expect(guessServer(-8)).toBe("america");
    expect(guessServer(0)).toBe("europe");
    expect(guessServer(9)).toBe("asia");
  });

  it("counts down and names the game day per server", () => {
    const now = Date.parse("2026-12-06T21:00:00Z");
    expect(secondsUntilReset(now, 22)).toBe(3600);
    expect(gameDay(now, 22)).toBe("2026-12-05");
    expect(gameDay(now, 5)).toBe("2026-12-06");
  });
});
