import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import {
  bestSet,
  COOKIE_NAMES,
  COOKIE_SETS,
  cookieProblem,
  cookiesToSend,
  looksLikeCookies,
  pasteInto,
  readPaste,
  tally,
  type CookieValues,
} from "./hoyolab-cookies";

const BACKEND = readFileSync(new URL("../../backend/app/services/hoyolab_cookies.py", import.meta.url), "utf8");

const CHECKIN = { ltuid_v2: "4000001", ltoken_v2: "v2_fake-token==", ltmid_v2: "fake_mid" };
const REDEEM = { account_id_v2: "4000001", cookie_token_v2: "v2_fake-code-token", account_mid_v2: "fake_mid" };
const OLDER = { ltuid: "4000001", ltoken: "fakeoldtoken" };

function line(values: Record<string, string>): string {
  return Object.entries(values)
    .map(([name, value]) => `${name}=${value}`)
    .join("; ");
}

function kept(text: string): CookieValues {
  const read = readPaste(text);
  if (read.refused) throw new Error("refused");
  return read.cookies;
}

describe("the cookie filter in the browser", () => {
  it("knows the same cookie sets, in the same order, as the server", () => {
    const sets = (name: string) => {
      const source = new RegExp(`${name} = \\(([\\s\\S]*?)\\)\\n(?=[A-Z])`).exec(BACKEND)?.[1] ?? "";
      return [...source.matchAll(/\(([^()]*)\)/g)].map(([, names]) => [...names.matchAll(/"(\w+)"/g)].map(([, found]) => found));
    };
    expect(sets("CHECKIN_SETS")).toEqual(COOKIE_SETS.checkin);
    expect(sets("REDEEM_SETS")).toEqual(COOKIE_SETS.redeem);
    expect(COOKIE_NAMES).toHaveLength(10);
  });

  it("keeps the ten allowed names and throws everything else away", () => {
    const read = kept(line({ _ga: "GA1.2.3", mi18nLang: "en-us", ...CHECKIN, DEVICEFP: "fake", ...REDEEM, _MHYUUID: "fake" }));
    expect(read).toEqual({ ...CHECKIN, ...REDEEM });
  });

  it.each(["stoken", "stoken_v2", "STOKEN", "stoken_anything"])("refuses the whole paste when it holds %s", (name) => {
    expect(readPaste(line({ ...CHECKIN, [name]: "fake" }))).toEqual({ refused: true });
    expect(readPaste(`ltuid_v2\t4000001\t.example.com\n${name}\tfake\t.example.com`)).toEqual({ refused: true });
  });

  it("reads a copied request header and rows copied from a table", () => {
    expect(kept(`cookie: ${line(CHECKIN)}`)).toEqual(CHECKIN);
    const rows = Object.entries(CHECKIN).map(([name, value]) => `${name}\t${value}\t.example.com\t/\tSession`);
    expect(kept(rows.join("\r\n"))).toEqual(CHECKIN);
  });

  it("strips quotes and spaces, skips empty values and keeps the first of two", () => {
    expect(kept('ltuid_v2=; ltuid_v2= "4000001" ; ltuid_v2=999')).toEqual({ ltuid_v2: "4000001" });
  });

  it("accepts the older names without _v2", () => {
    const values = kept(line(OLDER));
    expect(bestSet(values, "checkin")).toBe(1);
    expect(cookieProblem(values, false)).toBeNull();
    expect(cookiesToSend(values)).toBe("ltuid=4000001; ltoken=fakeoldtoken");
  });

  it("sends the newer set when both are complete, and never half a set", () => {
    const half = { account_id_v2: REDEEM.account_id_v2, cookie_token_v2: REDEEM.cookie_token_v2 };
    expect(cookiesToSend({ ...OLDER, ...CHECKIN, ...half })).toBe(line(CHECKIN));
    expect(cookiesToSend({ ...CHECKIN, ...REDEEM })).toBe(line({ ...CHECKIN, ...REDEEM }));
  });

  it("says which cookies were found and which are missing", () => {
    const values = kept(line({ ltuid_v2: "4000001", ltmid_v2: "fake_mid" }));
    expect(tally(values, "checkin", 0)).toEqual({ found: ["ltuid_v2", "ltmid_v2"], missing: ["ltoken_v2"] });
    expect(cookieProblem(values, false)).toEqual({ reason: "missing_checkin_cookies", names: ["ltoken_v2"] });
  });

  it("asks for the code cookies only when codes are turned on", () => {
    expect(cookieProblem(CHECKIN, false)).toBeNull();
    expect(cookieProblem(CHECKIN, true)?.reason).toBe("missing_redeem_cookies");
    expect(cookieProblem({ ...CHECKIN, ...REDEEM }, true)).toBeNull();
  });

  it("points at values that cannot be right and at two different accounts", () => {
    expect(cookieProblem({ ...CHECKIN, ltuid_v2: "not-a-number" }, false)).toEqual({
      reason: "invalid_value",
      names: ["ltuid_v2"],
    });
    expect(cookieProblem({ ...CHECKIN, ltoken_v2: "has space" }, false)?.names).toEqual(["ltoken_v2"]);
    expect(cookieProblem({ ...CHECKIN, ...REDEEM, account_id_v2: "5" }, false)).toEqual({
      reason: "different_accounts",
      names: ["ltuid_v2", "account_id_v2"],
    });
  });

  it("notices a whole cookie pasted into one box, but not a value that ends in =", () => {
    expect(looksLikeCookies("ltoken_v2=fake")).toBe(true);
    expect(looksLikeCookies("stoken=fake")).toBe(true);
    expect(looksLikeCookies(line(CHECKIN))).toBe(true);
    expect(looksLikeCookies("v2_fake-token==")).toBe(false);
    expect(looksLikeCookies("fakevalue=")).toBe(false);
  });
});

describe("one paste after another", () => {
  const NONE = { checkin: 0, redeem: 0 } as const;

  it("is only refused for the paste that held the refused cookie", () => {
    expect(pasteInto(CHECKIN, NONE, line({ stoken: "fake" }))).toMatchObject({ refused: true, values: {} });
    expect(pasteInto({}, NONE, "nothing useful")).toMatchObject({ refused: false, values: {}, total: 0 });
    expect(pasteInto({}, NONE, line(CHECKIN))).toMatchObject({ refused: false, values: CHECKIN, found: 3, total: 6 });
  });

  it("clears the red message in both cases, because every paste that is not refused reaches the form", () => {
    const source = (name: string) => readFileSync(new URL(`../app/components/account/hoyolab/${name}`, import.meta.url), "utf8");
    const take = /const take = [\s\S]*?\n {2}\};/.exec(source("CookieFields.tsx"))?.[0] ?? "";
    expect(take.match(/return;/g)).toHaveLength(1);
    expect(take).toMatch(/onRefused\(\);\s+return;/);
    expect(take).toContain("onChange(pasted.values, pasted.shapes);");
    const change = /onChange=\{\(next, nextShapes\) => \{([\s\S]*?)\n {10}\}\}/.exec(source("LinkForm.tsx"))?.[1] ?? "";
    expect(change).toContain("setCookieError(null)");
    expect(change).toContain("setFailure(null)");
  });
});
