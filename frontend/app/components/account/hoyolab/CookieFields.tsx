"use client";

import { useId, useState } from "react";
import { useTranslations } from "next-intl";
import { Button, TextInput, inputClasses } from "@/app/components/ui";
import { cn } from "@/lib/cn";
import {
  bestSet,
  clean,
  COOKIE_SETS,
  looksLikeCookies,
  readPaste,
  tally,
  type CookieGroup,
  type CookieName,
  type CookieValues,
} from "@/lib/hoyolab-cookies";
import { ReasonText } from "./parts";

export const NO_SHAPES: Record<CookieGroup, 0 | 1> = { checkin: 0, redeem: 0 };

const HIDDEN_VALUES: ReadonlySet<CookieName> = new Set(["ltoken_v2", "ltoken", "cookie_token_v2", "cookie_token"]);
const STEPS = ["open", "tools", "chrome", "find", "copy"] as const;
const HOYOLAB_URL = "https://www.hoyolab.com/";

const UNWATCHED = {
  autoComplete: "off",
  autoCorrect: "off",
  autoCapitalize: "none",
  spellCheck: false,
  translate: "no",
  "data-1p-ignore": "",
  "data-lpignore": "true",
  "data-bwignore": "",
} as const;

export interface CookieError {
  reason: "stoken_refused" | "missing_checkin_cookies" | "missing_redeem_cookies" | "invalid_value" | "different_accounts";
  names: readonly CookieName[];
}

export interface CookieFieldsProps {
  values: CookieValues;
  shapes: Record<CookieGroup, 0 | 1>;
  error: CookieError | null;
  onChange: (values: CookieValues, shapes: Record<CookieGroup, 0 | 1>) => void;
  onRefused: () => void;
}

function CookieSteps() {
  const t = useTranslations("hoyolab.cookies");
  return (
    <>
      <p>{t("phone")}</p>
      <ol className="list-decimal space-y-1.5 pl-5">
        {STEPS.map((step) => (
          <li key={step}>
            {t.rich(`steps.${step}`, {
              site: (chunks) => (
                <a href={HOYOLAB_URL} target="_blank" rel="noopener noreferrer" className="link">
                  {chunks}
                </a>
              ),
            })}
          </li>
        ))}
      </ol>
      <p className="font-bold">{t("warning")}</p>
    </>
  );
}

function CookieGroupFields({
  group,
  values,
  set,
  error,
  errorId,
  onValue,
  onSet,
}: {
  group: CookieGroup;
  values: CookieValues;
  set: 0 | 1;
  error: CookieError | null;
  errorId: string;
  onValue: (name: CookieName, text: string) => void;
  onSet: (set: 0 | 1) => void;
}) {
  const t = useTranslations("hoyolab.cookies");
  const id = useId();
  const { found, missing } = tally(values, group, set);
  const names: readonly CookieName[] = COOKIE_SETS[group][set];
  return (
    <fieldset className="min-w-0 border-t border-rule pt-4">
      <legend className="float-left w-full font-bold">{t(group)}</legend>
      <p className="clear-both text-small text-muted">{t(`${group}Note`)}</p>
      <div className="mt-3 flex flex-col gap-3">
        {names.map((name) => {
          const wrong = error?.names.includes(name) ?? false;
          return (
            <div key={name}>
              <label htmlFor={`${id}-${name}`} translate="no" className="mb-1 block text-small font-bold">
                {name}
              </label>
              <TextInput
                id={`${id}-${name}`}
                value={values[name] ?? ""}
                onChange={(event) => onValue(name, event.target.value)}
                aria-invalid={wrong || undefined}
                aria-describedby={wrong ? errorId : undefined}
                data-cookie={name}
                className={cn(
                  "aria-invalid:border-2 aria-invalid:border-danger",
                  HIDDEN_VALUES.has(name) && "[-webkit-text-security:disc]",
                )}
                {...UNWATCHED}
              />
            </div>
          );
        })}
      </div>
      {found.length > 0 && (
        <p className="mt-2 text-small [overflow-wrap:anywhere]">
          {t("found", { names: found.join(", ") })}{" "}
          {missing.length > 0 && <b>{t("missing", { names: missing.join(", ") })}</b>}
        </p>
      )}
      <label className="mt-1 flex min-h-11 cursor-pointer items-center gap-3 text-small">
        <input
          type="checkbox"
          checked={set === 1}
          autoComplete="off"
          onChange={(event) => onSet(event.target.checked ? 1 : 0)}
          className="size-5 flex-none accent-[var(--action)]"
        />
        <span>{t("older")}</span>
      </label>
    </fieldset>
  );
}

export function CookieFields({ values, shapes, error, onChange, onRefused }: CookieFieldsProps) {
  const t = useTranslations("hoyolab.cookies");
  const id = useId();
  const [typed, setTyped] = useState("");
  const [heard, setHeard] = useState("");
  const errorId = `${id}-error`;

  const take = (text: string) => {
    setTyped("");
    const read = readPaste(text);
    if (read.refused) {
      setHeard("");
      onRefused();
      return;
    }
    const names = Object.keys(read.cookies);
    if (names.length === 0) {
      setHeard(t("pasteNone"));
      return;
    }
    const next = { ...clean(values), ...read.cookies };
    const sets = { checkin: bestSet(next, "checkin"), redeem: bestSet(next, "redeem") };
    const total = COOKIE_SETS.checkin[sets.checkin].length + COOKIE_SETS.redeem[sets.redeem].length;
    const shown = tally(next, "checkin", sets.checkin).found.length + tally(next, "redeem", sets.redeem).found.length;
    setHeard(t("pasteFound", { found: shown, total }));
    onChange(next, sets);
  };

  const setValue = (name: CookieName, text: string) => {
    if (looksLikeCookies(text)) take(text);
    else onChange({ ...values, [name]: text }, shapes);
  };

  return (
    <section aria-labelledby={`${id}-title`} className="flex min-w-0 flex-col gap-4">
      <h3 id={`${id}-title`} className="text-subhead">
        {t("title")}
      </h3>
      <CookieSteps />
      <div>
        <label htmlFor={`${id}-paste`} className="mb-1 block font-bold">
          {t("pasteLabel")}
        </label>
        <p id={`${id}-hint`} className="mb-2 text-small text-muted">
          {t("pasteHint")}
        </p>
        <textarea
          id={`${id}-paste`}
          rows={2}
          value={typed}
          aria-describedby={`${id}-hint`}
          onPaste={(event) => {
            event.preventDefault();
            take(event.clipboardData.getData("text"));
          }}
          onChange={(event) => setTyped(event.target.value)}
          className={cn(inputClasses(), "h-auto resize-none py-3 sm:h-auto [-webkit-text-security:disc]")}
          {...UNWATCHED}
        />
        {typed.trim() && (
          <Button variant="secondary" size="compact" className="mt-2" onClick={() => take(typed)}>
            {t("pasteButton")}
          </Button>
        )}
        <p role="status" className="mt-1 text-small font-bold empty:hidden">
          {heard}
        </p>
      </div>
      {error && <ReasonText id={errorId} reason={error.reason} />}
      {(["checkin", "redeem"] as const).map((group) => (
        <CookieGroupFields
          key={group}
          group={group}
          values={values}
          set={shapes[group]}
          error={error}
          errorId={errorId}
          onValue={setValue}
          onSet={(set) => onChange(values, { ...shapes, [group]: set })}
        />
      ))}
    </section>
  );
}
