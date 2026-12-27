export const COOKIE_SETS = {
  checkin: [
    ["ltuid_v2", "ltoken_v2", "ltmid_v2"],
    ["ltuid", "ltoken"],
  ],
  redeem: [
    ["account_id_v2", "cookie_token_v2", "account_mid_v2"],
    ["account_id", "cookie_token"],
  ],
} as const;

export type CookieGroup = keyof typeof COOKIE_SETS;
export type CookieName = (typeof COOKIE_SETS)[CookieGroup][number][number];
export type CookieValues = Partial<Record<CookieName, string>>;

export type CookieReason =
  | "missing_checkin_cookies"
  | "missing_redeem_cookies"
  | "invalid_value"
  | "different_accounts";

export interface CookieProblem {
  reason: CookieReason;
  names: CookieName[];
}

export type PasteResult = { refused: true } | { refused: false; cookies: CookieValues };

export const COOKIE_NAMES: readonly CookieName[] = Object.values(COOKIE_SETS).flat(2);

const ALLOWED: ReadonlySet<string> = new Set(COOKIE_NAMES);
const REFUSED_PREFIX = "stoken";
const VALUE = /^[A-Za-z0-9_.~+/=%|:-]{1,4096}$/;
const ACCOUNT_ID = /^[0-9]{1,20}$/;
const ACCOUNT_ID_NAMES: ReadonlySet<string> = new Set(
  Object.values(COOKIE_SETS).flatMap((sets) => sets.map((names) => names[0])),
);
const SEVERAL = /[;\r\n\t]/;

function pairs(text: string): [string, string][] {
  return text.split(/[;\r\n]+/).flatMap((part): [string, string][] => {
    const bare = part.replace(/^\s*cookie:/i, "");
    const cells = bare.split("\t");
    if (cells.length > 1) return [[cells[0].trim(), cells[1]]];
    const at = bare.indexOf("=");
    return at < 0 ? [] : [[bare.slice(0, at).trim(), bare.slice(at + 1)]];
  });
}

export function readPaste(text: string): PasteResult {
  const cookies: CookieValues = {};
  for (const [name, raw] of pairs(text)) {
    if (name.toLowerCase().startsWith(REFUSED_PREFIX)) return { refused: true };
    const value = raw.trim().replace(/^"+|"+$/g, "");
    if (ALLOWED.has(name) && value) cookies[name as CookieName] ??= value;
  }
  return { refused: false, cookies };
}

export function looksLikeCookies(text: string): boolean {
  if (SEVERAL.test(text.trim())) return true;
  const name = pairs(text)[0]?.[0] ?? "";
  return ALLOWED.has(name) || name.toLowerCase().startsWith(REFUSED_PREFIX);
}

export function clean(values: CookieValues): CookieValues {
  return Object.fromEntries(
    Object.entries(values)
      .map(([name, value]) => [name, value.trim()])
      .filter(([, value]) => value),
  );
}

export function bestSet(values: CookieValues, group: CookieGroup): 0 | 1 {
  const [current, older] = COOKIE_SETS[group].map((names) => names.filter((name) => values[name]?.trim()).length);
  if (current === COOKIE_SETS[group][0].length) return 0;
  if (older === COOKIE_SETS[group][1].length) return 1;
  return older > current ? 1 : 0;
}

export function tally(values: CookieValues, group: CookieGroup, set: 0 | 1): { found: CookieName[]; missing: CookieName[] } {
  const names: readonly CookieName[] = COOKIE_SETS[group][set];
  return {
    found: names.filter((name) => values[name]?.trim()),
    missing: names.filter((name) => !values[name]?.trim()),
  };
}

export interface Pasted {
  refused: boolean;
  values: CookieValues;
  shapes: Record<CookieGroup, 0 | 1>;
  found: number;
  total: number;
}

export function pasteInto(values: CookieValues, shapes: Pasted["shapes"], text: string): Pasted {
  const read = readPaste(text);
  if (read.refused) return { refused: true, values: {}, shapes, found: 0, total: 0 };
  if (Object.keys(read.cookies).length === 0) return { refused: false, values, shapes, found: 0, total: 0 };
  const next = { ...clean(values), ...read.cookies };
  const sets = { checkin: bestSet(next, "checkin"), redeem: bestSet(next, "redeem") };
  const groups = (["checkin", "redeem"] as const).map((group) => tally(next, group, sets[group]));
  return {
    refused: false,
    values: next,
    shapes: sets,
    found: groups.reduce((sum, { found }) => sum + found.length, 0),
    total: groups.reduce((sum, { found, missing }) => sum + found.length + missing.length, 0),
  };
}

function completeSet(values: CookieValues, group: CookieGroup): readonly CookieName[] {
  return COOKIE_SETS[group].find((names) => names.every((name) => values[name])) ?? [];
}

export function cookiesToSend(values: CookieValues): string {
  const kept = clean(values);
  return [...completeSet(kept, "checkin"), ...completeSet(kept, "redeem")]
    .map((name) => `${name}=${kept[name]}`)
    .join("; ");
}

export function cookieProblem(values: CookieValues, redeemWanted: boolean): CookieProblem | null {
  const kept = clean(values);
  const checkin = completeSet(kept, "checkin");
  if (checkin.length === 0) {
    return { reason: "missing_checkin_cookies", names: tally(kept, "checkin", bestSet(kept, "checkin")).missing };
  }
  const redeem = completeSet(kept, "redeem");
  if (redeemWanted && redeem.length === 0) {
    return { reason: "missing_redeem_cookies", names: tally(kept, "redeem", bestSet(kept, "redeem")).missing };
  }
  const sent = [...checkin, ...redeem];
  const odd = sent.filter((name) => !(ACCOUNT_ID_NAMES.has(name) ? ACCOUNT_ID : VALUE).test(kept[name] ?? ""));
  if (odd.length > 0) return { reason: "invalid_value", names: odd };
  const ids = sent.filter((name) => ACCOUNT_ID_NAMES.has(name));
  if (new Set(ids.map((name) => kept[name])).size > 1) return { reason: "different_accounts", names: ids };
  return null;
}
