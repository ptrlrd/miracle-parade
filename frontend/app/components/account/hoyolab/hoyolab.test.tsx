import { readFileSync } from "node:fs";
import type { ReactNode } from "react";
import { NextIntlClientProvider } from "next-intl";
import { renderToStaticMarkup } from "react-dom/server";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { NO_CHOICES, type HoyolabLink, type HoyolabStatus, type LinkChoices } from "@/lib/hoyolab";
import eng from "@/messages/eng.json";

const place = vi.hoisted(() => ({ pathname: "/account/hoyolab" }));

vi.mock("next/navigation", async (original) => ({
  ...(await original<typeof import("next/navigation")>()),
  usePathname: () => place.pathname,
}));
vi.mock("next-intl/server", () => ({ getTranslations: async () => (key: string) => key }));
vi.mock("@/app/components/shell/withMessages", () => ({ withMessages: (_: string[], page: unknown) => page }));
vi.mock("@/i18n/navigation", () => ({
  getPathname: ({ href }: { href: string }) => href,
  Link: ({ href, children }: { href: string; children: ReactNode }) => <a href={href}>{children}</a>,
}));

import { generateMetadata } from "@/app/[locale]/account/hoyolab/page";
import { PublicPagesOnly } from "@/app/components/shell/PublicPagesOnly";
import { CookieFields, NO_SHAPES } from "./CookieFields";
import { CookieListPicture } from "./CookieListPicture";
import { BackLink, LimitedStage } from "./HoyolabPage";
import { HoyolabSettingRow } from "./HoyolabRow";
import { LinkedView } from "./LinkedView";
import { LinkForm } from "./LinkForm";
import { emptyBoxes } from "./empty-boxes";
import { localMoment } from "./local-moment";
import { ReasonText, ResetTime } from "./parts";

const RESETS_AT = "2026-12-28T16:00:00+00:00";
const RESET_TIME = localMoment("eng", RESETS_AT);

const nothing = () => undefined;

function render(node: ReactNode): string {
  return renderToStaticMarkup(
    <NextIntlClientProvider locale="eng" messages={eng} timeZone="UTC">
      <ResetTime.Provider value={RESETS_AT}>{node}</ResetTime.Provider>
    </NextIntlClientProvider>,
  );
}

function form(choices?: Partial<LinkChoices>): string {
  return render(
    <LinkForm
      headingRef={null}
      initial={choices && { ...NO_CHOICES, ...choices }}
      onLinked={nothing}
      onSignedOut={nothing}
    />,
  );
}

const submitTag = (html: string) => /<button type="submit"[^>]*>/.exec(html)?.[0] ?? "";
const inputs = (html: string) => html.match(/<(?:input|textarea)[^>]*>/g) ?? [];

function status(change: Partial<HoyolabStatus> = {}): HoyolabStatus {
  return { available: true, consentVersion: 1, worker: { online: true, pausedUntil: null, full: [], resetsAt: RESETS_AT }, link: null, ...change };
}

const LINK: HoyolabLink = {
  gameUid: "1700000001",
  region: "prod_test",
  source: "site",
  consentVersion: 1,
  linkedAt: "2026-12-26T18:00:00+00:00",
  notify: "problems",
  pausedUntil: null,
  manualRunsLeft: 3,
  checkin: { auto: true, status: "active", doneToday: false, skippedToday: false, lastDay: "2026-12-26", nextAt: null },
  redeem: { auto: false, status: "active", hasCookies: true, codes: [] },
  problems: [],
  jobs: [],
};

function linked(change: Partial<HoyolabLink> = {}): string {
  return render(
    <LinkedView
      headingRef={null}
      link={{ ...LINK, ...change }}
      busy={null}
      failure={null}
      asked={[]}
      onSettings={nothing}
      onRun={nothing}
      onResume={nothing}
      onRelink={nothing}
    />,
  );
}

const button = (html: string, label: string) => new RegExp(`<button[^>]*>${label}</button>`).exec(html)?.[0] ?? null;

describe("the link form", () => {
  it("starts with nothing ticked and the button off", () => {
    const html = form();
    expect(html).not.toContain("checked=\"\"");
    expect(submitTag(html)).toContain("disabled=\"\"");
    expect(html).toContain("Tick both required boxes to go on.");
  });

  it("turns the button on only when both boxes are ticked and something is to be turned on", () => {
    expect(submitTag(form({ understood: true }))).toContain("disabled=\"\"");
    expect(submitTag(form({ ownAccount: true }))).toContain("disabled=\"\"");
    expect(submitTag(form({ autoCheckin: true, autoRedeem: true }))).toContain("disabled=\"\"");
    const nothingOn = form({ understood: true, ownAccount: true });
    expect(submitTag(nothingOn)).toContain("disabled=\"\"");
    expect(nothingOn).toContain(eng.hoyolab.form.needFeature);
    for (const feature of ["autoCheckin", "autoRedeem"] as const) {
      const ready = submitTag(form({ understood: true, ownAccount: true, [feature]: true }));
      expect(ready).not.toBe("");
      expect(ready).not.toContain("disabled=\"\"");
    }
  });

  it("shows the whole consent text before the first cookie box", () => {
    const text = form().replaceAll("&#x27;", "'");
    const first = text.indexOf("data-cookie");
    for (const key of ["intro", "store", "power", "risk", "stopping", "fans", "understood", "ownAccount"] as const) {
      const at = text.replace(/<\/?b[^>]*>/g, "").indexOf(eng.hoyolab.consent[key].replace(/<\/?b>/g, ""));
      expect(at, key).toBeGreaterThan(-1);
      expect(at, key).toBeLessThan(first);
    }
  });

  it("gives no cookie box a name, so a cookie can never end up in an address", () => {
    const html = form({ understood: true, ownAccount: true });
    const boxes = inputs(html);
    expect(boxes.filter((tag) => tag.includes("data-cookie"))).toHaveLength(6);
    for (const tag of boxes) {
      expect(tag).toMatch(/autoComplete="off"|autocomplete="off"/i);
      expect(tag).not.toContain(" name=");
    }
    expect(html).toMatch(/<form[^>]*method="post"/);
  });

  it("empties the boxes themselves when the page is left, not only the saved state", () => {
    const box = { value: "secret" };
    const paste = { value: "ltoken_v2=secret" };
    const asked: string[] = [];
    emptyBoxes({ querySelectorAll: (query: string) => (asked.push(query), [box, paste]) } as unknown as ParentNode);
    expect([box.value, paste.value]).toEqual(["", ""]);
    expect(asked).toEqual(['input:not([type="checkbox"]), textarea']);
    const source = readFileSync(new URL("LinkForm.tsx", import.meta.url), "utf8");
    const forget = /const forget = \(\) => \{([\s\S]*?)\n {4}\};/.exec(source)?.[1] ?? "";
    expect(forget).toContain("emptyBoxes(boxes)");
    expect(source).toContain('addEventListener("pagehide", forget)');
  });

  it("never stores what is typed", () => {
    for (const file of ["LinkForm.tsx", "CookieFields.tsx", "HoyolabPage.tsx"]) {
      const source = readFileSync(new URL(file, import.meta.url), "utf8");
      expect(source).not.toMatch(/localStorage|sessionStorage|console\.|history\.|URLSearchParams/);
    }
  });
});

describe("the cookie boxes", () => {
  const values = { ltuid_v2: "4000001" };

  it("tie an error to the box it is about", () => {
    const html = render(
      <CookieFields
        values={values}
        shapes={NO_SHAPES}
        error={{ reason: "missing_checkin_cookies", names: ["ltoken_v2"] }}
        onChange={nothing}
        onRefused={nothing}
      />,
    );
    const box = (name: string) => inputs(html).find((tag) => tag.includes(`data-cookie="${name}"`)) ?? "";
    const errorId = /aria-describedby="([^"]+)"/.exec(box("ltoken_v2"))?.[1];
    expect(box("ltoken_v2")).toContain('aria-invalid="true"');
    expect(html).toContain(`<p id="${errorId}" role="alert"`);
    expect(box("ltuid_v2")).not.toContain('aria-invalid="');
    expect(html).toContain("Found: ltuid_v2.");
    expect(html).toContain("Missing: ltoken_v2, ltmid_v2.");
  });

  it("switch to the older names", () => {
    const html = render(
      <CookieFields values={{}} shapes={{ checkin: 1, redeem: 0 }} error={null} onChange={nothing} onRefused={nothing} />,
    );
    const shown = [...html.matchAll(/data-cookie="(\w+)"/g)].map(([, name]) => name);
    expect(shown).toEqual(["ltuid", "ltoken", "account_id_v2", "cookie_token_v2", "account_mid_v2"]);
  });
});

describe("the cookie steps", () => {
  const text = form().replace(/<[^>]*>/g, "").replaceAll("&#x27;", "'").replaceAll("&gt;", ">").replaceAll("&quot;", '"');

  it("name the one list, the hidden tab, the left column and how to copy a value", () => {
    for (const said of [
      "https://www.hoyolab.com",
      ">> arrow",
      "left column",
      "small arrow next to Cookies to expand it",
      "every cookie you need is in it",
      "Double-click its value",
      "Command + C",
      "Command + Option + I",
      "Request Headers",
    ]) {
      expect(text).toContain(said);
    }
  });

  it("have a place for a labeled picture and ship none until there is one", () => {
    expect(form()).not.toContain("<img");
    const html = render(<CookieListPicture picture={{ src: "https://cdn.test/list.png", width: 1200, height: 700 }} />);
    expect(html).toContain('src="https://cdn.test/list.png"');
    expect(html).toContain("https://www.hoyolab.com selected");
  });
});

describe("limits", () => {
  const words = (html: string) => html.replaceAll("&#x27;", "'");
  const waiting = (result: string) => ({
    ...LINK,
    jobs: [{ id: "1", kind: "verify" as const, source: "site" as const, code: null, state: "queued" as const, result, createdAt: "", finishedAt: null }],
  });

  it("tell the shared limit from the player's own, with the reset in local time", () => {
    const shared = words(render(<LimitedStage headingRef={null} link={waiting("shared_limit")} />));
    const own = words(render(<LimitedStage headingRef={null} link={waiting("daily_limit")} />));
    expect(shared).toContain("today's limit for everyone");
    expect(own).not.toContain("everyone");
    for (const html of [shared, own]) expect(html).toContain(`after the reset at ${RESET_TIME}`);
    expect(shared).toContain("message on Discord");
    expect(render(<LimitedStage headingRef={null} link={{ ...waiting("shared_limit"), notify: "off" }} />)).not.toContain("message on Discord");
  });

  it("are given with the time they end", () => {
    for (const reason of ["shared_limit", "daily_limit", "links_used_up"] as const) {
      const html = words(render(<ReasonText reason={reason} />));
      expect(html).toContain(RESET_TIME);
      expect(html).not.toContain("tomorrow");
    }
  });

  it("show a skipped check-in and what to do today", () => {
    const html = words(linked({ checkin: { ...LINK.checkin, skippedToday: true } }));
    expect(html).toContain("Check in yourself on HoYoLAB today");
    expect(html).toContain(RESET_TIME);
  });
});

describe("the linked screen", () => {
  it("says plainly that nothing runs when both features are off", () => {
    const off = linked({ checkin: { ...LINK.checkin, auto: false } });
    expect(off).toContain(eng.hoyolab.linked.nothingRuns);
    expect(off).not.toContain(">Ready<");
    expect(linked()).not.toContain(eng.hoyolab.linked.nothingRuns);
    expect(linked()).toContain(">Ready<");
  });

  it("lets a working link run both features by hand", () => {
    const html = linked();
    expect(button(html, "Check in now")).not.toContain("disabled=\"\"");
    expect(button(html, "Redeem codes now")).not.toContain("disabled=\"\"");
    expect(button(html, "Resume")).toBeNull();
  });

  it("stops manual runs once the day's runs are used or a check-in is done", () => {
    expect(button(linked({ manualRunsLeft: 0 }), "Redeem codes now")).toContain("disabled=\"\"");
    expect(button(linked({ checkin: { ...LINK.checkin, doneToday: true } }), "Check in now")).toContain("disabled=\"\"");
  });

  it("says where the link was made and offers codes to one made in Discord", () => {
    const site = linked();
    expect(site).toContain("Linked on this website.");
    expect(site).not.toContain("Linked in Discord");
    const html = linked({
      source: "discord",
      redeem: { ...LINK.redeem, status: "no_cookies", hasCookies: false },
    });
    expect(html).toContain("Linked in Discord, check-in only.");
    expect(button(html, "Link again here to add codes")).not.toContain("disabled=\"\"");
    expect(button(html, "Check in now")).not.toContain("disabled=\"\"");
    expect(button(html, "Redeem codes now")).toBeNull();
  });

  it("offers Resume after a captcha, in our words and not the server's", () => {
    const problem = { feature: "checkin" as const, status: "captcha", text: "server words" };
    const html = linked({ checkin: { ...LINK.checkin, status: "captcha" }, problems: [problem] });
    expect(html).toContain(eng.hoyolab.problem.checkin.captcha);
    expect(html).not.toContain("server words");
    expect(button(html, "Resume")).not.toBeNull();
    expect(button(html, "Link again")).toBeNull();
  });

  it("shows one panel with Link again when the terms changed, the account is linked elsewhere or was stopped too often", () => {
    for (const status of ["consent_outdated", "linked_elsewhere", "stopped_too_often"] as const) {
      const html = linked({
        gameUid: status === "linked_elsewhere" ? null : LINK.gameUid,
        checkin: { ...LINK.checkin, status },
        redeem: { ...LINK.redeem, status },
        problems: [{ feature: "link", status }],
      });
      expect(html.split(eng.hoyolab.problem.link[status])).toHaveLength(2);
      expect(button(html, "Link again")).not.toBeNull();
      expect(button(html, "Resume")).toBeNull();
    }
  });

  it("asks for fresh cookies when they stop working", () => {
    const html = linked({
      checkin: { ...LINK.checkin, status: "cookies_rejected" },
      problems: [{ feature: "checkin", status: "cookies_rejected" }],
    });
    expect(button(html, "Link again")).not.toBeNull();
    expect(button(html, "Resume")).toBeNull();
  });
});

describe("the settings row", () => {
  it("stays away until the feature is open to the player", () => {
    expect(render(<HoyolabSettingRow status={null} />)).toBe("");
    expect(render(<HoyolabSettingRow status={status({ available: false })} />)).toBe("");
  });

  it("leads to the page with a plain link, so it opens as a new document", () => {
    const html = render(<HoyolabSettingRow status={status()} />);
    expect(html).toContain('<a href="/account/hoyolab"');
    expect(html).toContain("Set it up");
    expect(readFileSync(new URL("HoyolabRow.tsx", import.meta.url), "utf8")).not.toMatch(/\bLink\b/);
  });

  it("stays for someone who still has a link to remove", () => {
    expect(render(<HoyolabSettingRow status={status({ available: false, link: LINK })} />)).toContain("Manage your link");
  });
});

describe("leaving the page", () => {
  it("does not tell the next page where the visitor came from", () => {
    for (const html of [render(<BackLink />), form()]) {
      const back = html.match(/<a [^>]*href="\/account#settings"[^>]*>/g) ?? [];
      expect(back).toHaveLength(1);
      expect(back[0]).toContain('rel="noreferrer"');
    }
  });

  it("asks the browser for no referrer in the page itself, whatever header a proxy adds", async () => {
    expect((await generateMetadata()).referrer).toBe("no-referrer");
  });
});

describe("analytics", () => {
  beforeEach(() => {
    place.pathname = "/account/hoyolab";
  });

  const inside = () => render(<PublicPagesOnly>tag</PublicPagesOnly>);

  it("is left out of the link page in every language and kept elsewhere", () => {
    expect(inside()).toBe("");
    place.pathname = "/jpn/account/hoyolab";
    expect(inside()).toBe("");
    place.pathname = "/account";
    expect(inside()).toBe("tag");
  });

  it("is only ever placed inside that gate by the layout", () => {
    const layout = readFileSync(new URL("../../../[locale]/layout.tsx", import.meta.url), "utf8");
    const gated = [...layout.matchAll(/<PublicPagesOnly>([\s\S]*?)<\/PublicPagesOnly>/g)].map(([, body]) => body).join("");
    for (const name of ["AnalyticsTag", "ConsentBar", "AskSite"]) {
      expect(layout.match(new RegExp(`<${name} />`, "g"))).toHaveLength(1);
      expect(gated).toContain(`<${name} />`);
    }
  });
});
