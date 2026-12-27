"use client";

import { useId, useLayoutEffect, useRef, useState, type FormEvent } from "react";
import { useLocale, useTranslations } from "next-intl";
import { Button, buttonClasses } from "@/app/components/ui";
import type { Locale } from "@/i18n/locales";
import { getPathname } from "@/i18n/navigation";
import { editorApi } from "@/lib/editor-api";
import {
  consentGiven,
  featureChosen,
  CONSENT_VERSION,
  NO_CHOICES,
  reasonOf,
  type HoyolabStatus,
  type LinkChoices,
  type Notify,
  type Reason,
} from "@/lib/hoyolab";
import { cookieProblem, cookiesToSend, type CookieValues } from "@/lib/hoyolab-cookies";
import { CookieFields, NO_SHAPES, type CookieError } from "./CookieFields";
import { emptyBoxes } from "./empty-boxes";
import { Check, ReasonText, StageHeading, type HeadingRef } from "./parts";

const NOT_NOW: ReadonlySet<Reason> = new Set(["links_used_up", "not_available", "consent_changed"]);
const pasteHelps = (reason: Reason) => !NOT_NOW.has(reason);

const CONSENT_PARTS = ["store", "power", "risk", "stopping"] as const;

function ConsentText() {
  const t = useTranslations("hoyolab.consent");
  const settings = useTranslations("account.settings");
  const locale = useLocale() as Locale;
  return (
    <div className="flex max-w-measure flex-col gap-4">
      <p>{t("intro")}</p>
      {CONSENT_PARTS.map((part) => (
        <p key={part}>{t.rich(part, { b: (chunks) => <b className="font-extrabold">{chunks}</b> })}</p>
      ))}
      <p>{t("fans")}</p>
      <a
        href={getPathname({ href: "/privacy#hoyolab", locale })}
        target="_blank"
        rel="noreferrer"
        className="link inline-flex min-h-11 items-center self-start font-bold"
      >
        {settings("privacyLink")}
      </a>
    </div>
  );
}

export interface LinkFormProps {
  headingRef: HeadingRef;
  initial?: LinkChoices;
  notify?: Notify;
  onLinked: (status: HoyolabStatus) => void;
  onSignedOut: () => void;
  onCancel?: () => void;
}

export function LinkForm({
  headingRef,
  initial = NO_CHOICES,
  notify = "problems",
  onLinked,
  onSignedOut,
  onCancel,
}: LinkFormProps) {
  const t = useTranslations("hoyolab.consent");
  const f = useTranslations("hoyolab.form");
  const locale = useLocale() as Locale;
  const id = useId();
  const form = useRef<HTMLFormElement>(null);
  const [choices, setChoices] = useState(initial);
  const [values, setValues] = useState<CookieValues>({});
  const [shapes, setShapes] = useState(NO_SHAPES);
  const [round, setRound] = useState(0);
  const [cookieError, setCookieError] = useState<CookieError | null>(null);
  const [failure, setFailure] = useState<Reason | null>(null);
  const [busy, setBusy] = useState(false);
  const agreed = consentGiven(choices);
  const ready = agreed && featureChosen(choices);

  useLayoutEffect(() => {
    const boxes = form.current;
    const forget = () => {
      if (boxes) emptyBoxes(boxes);
      setValues({});
      setRound((before) => before + 1);
      setCookieError(null);
    };
    window.addEventListener("pagehide", forget);
    return () => {
      window.removeEventListener("pagehide", forget);
      forget();
    };
  }, []);

  const choose = (change: Partial<LinkChoices>) => setChoices((now) => ({ ...now, ...change }));

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    if (!ready || busy) return;
    setFailure(null);
    const problem = cookieProblem(values, choices.autoRedeem);
    setCookieError(problem);
    if (problem) {
      form.current?.querySelector<HTMLInputElement>(`[data-cookie="${problem.names[0]}"]`)?.focus();
      return;
    }
    const cookies = cookiesToSend(values);
    setValues({});
    setBusy(true);
    try {
      onLinked(
        await editorApi.linkHoyolab({
          cookies,
          understood: true,
          ownAccount: true,
          consentVersion: CONSENT_VERSION,
          autoCheckin: choices.autoCheckin,
          autoRedeem: choices.autoRedeem,
          notify,
        }),
      );
    } catch (error) {
      const reason = reasonOf(error);
      if (reason === "signed_out") onSignedOut();
      setFailure(reason);
      setBusy(false);
    }
  };

  return (
    <form
      ref={form}
      method="post"
      autoComplete="off"
      noValidate
      onSubmit={(event) => void submit(event)}
      className="grid gap-x-16 gap-y-8 lg:grid-cols-2 lg:items-start"
    >
      <div className="flex min-w-0 flex-col gap-5">
        <StageHeading ref={headingRef}>{t("title")}</StageHeading>
        <ConsentText />
        <div className="border-t border-rule pt-2">
          <p id={`${id}-required`} className="text-small text-muted">
            {f("required")}
          </p>
          <Check
            required
            checked={choices.understood}
            describedBy={`${id}-required`}
            onChange={(understood) => choose({ understood })}
          >
            {t("understood")}
          </Check>
          <Check
            required
            checked={choices.ownAccount}
            describedBy={`${id}-required`}
            onChange={(ownAccount) => choose({ ownAccount })}
          >
            {t("ownAccount")}
          </Check>
        </div>
        <fieldset className="border-t border-rule pt-3">
          <legend className="float-left w-full font-bold">{t("turnOn")}</legend>
          <div className="clear-both flex flex-wrap gap-x-8">
            <Check checked={choices.autoCheckin} onChange={(autoCheckin) => choose({ autoCheckin })}>
              {t("autoCheckin")}
            </Check>
            <Check checked={choices.autoRedeem} onChange={(autoRedeem) => choose({ autoRedeem })}>
              {t("autoRedeem")}
            </Check>
          </div>
        </fieldset>
      </div>
      <div className="flex min-w-0 flex-col gap-6">
        <CookieFields
          key={round}
          values={values}
          shapes={shapes}
          error={cookieError}
          onChange={(next, nextShapes) => {
            setValues(next);
            setShapes(nextShapes);
            setCookieError(null);
            setFailure(null);
          }}
          onRefused={() => {
            setValues({});
            setFailure(null);
            setCookieError({ reason: "stoken_refused", names: [] });
          }}
        />
        <div className="flex flex-col gap-3 border-t border-line-strong pt-5">
          {failure && <ReasonText reason={failure}>{pasteHelps(failure) && f("pasteAgain")}</ReasonText>}
          {!ready && (
            <p id={`${id}-gate`} className="text-small text-muted">
              {f(agreed ? "needFeature" : "needBoxes")}
            </p>
          )}
          <div className="flex flex-wrap gap-3">
            <Button
              type="submit"
              disabled={!ready || busy}
              aria-busy={busy}
              aria-describedby={ready ? undefined : `${id}-gate`}
              className="max-sm:w-full"
            >
              {busy ? f("linking") : t("submit")}
            </Button>
            {onCancel ? (
              <Button variant="secondary" disabled={busy} className="max-sm:w-full" onClick={onCancel}>
                {t("cancel")}
              </Button>
            ) : (
              <a
                href={getPathname({ href: "/account#settings", locale })}
                rel="noreferrer"
                className={`${buttonClasses({ variant: "secondary" })} max-sm:w-full`}
              >
                {t("cancel")}
              </a>
            )}
          </div>
        </div>
      </div>
    </form>
  );
}
