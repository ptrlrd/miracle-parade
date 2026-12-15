"use client";

import { useState } from "react";
import { useLocale, useTranslations } from "next-intl";
import { Button, buttonClasses, inputClasses } from "@/app/components/ui";
import { cn } from "@/lib/cn";
import { UNINSTALL_FEEDBACK_PATH } from "@/lib/editor-api";
import { DISCORD_URL } from "@/lib/site";

const REASONS = [
  "reinstalling",
  "bugs",
  "performance",
  "not-useful",
  "confusing",
  "missing-features",
  "stopped-playing",
  "not-working",
] as const;
type Reason = (typeof REASONS)[number];
const DETAIL: Partial<Record<Reason, "bugs" | "missing-features">> = {
  bugs: "bugs",
  "missing-features": "missing-features",
};
const RETURNS = ["yes", "maybe", "no"] as const;
const RATINGS = Array.from({ length: 10 }, (_, at) => at + 1);

type Status = "idle" | "sending" | "sent" | "failed";

function appVersion(): string | null {
  const params = new URLSearchParams(window.location.search);
  return params.get("version");
}

export function UninstallSurvey() {
  const t = useTranslations("uninstall");
  const locale = useLocale();
  const [reason, setReason] = useState<Reason | null>(null);
  const [detail, setDetail] = useState("");
  const [rating, setRating] = useState<number | null>(null);
  const [improvement, setImprovement] = useState("");
  const [wouldReturn, setWouldReturn] = useState<
    (typeof RETURNS)[number] | null
  >(null);
  const [status, setStatus] = useState<Status>("idle");

  const send = async () => {
    setStatus("sending");
    try {
      const response = await fetch(UNINSTALL_FEEDBACK_PATH, {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          reason,
          reasonDetail: reason && DETAIL[reason] ? detail.trim() || null : null,
          rating,
          improvement: improvement.trim() || null,
          wouldReturn,
          appVersion: appVersion(),
          lang: locale,
        }),
      });
      setStatus(response.ok ? "sent" : "failed");
    } catch {
      setStatus("failed");
    }
  };

  if (status === "sent") {
    return (
      <div className="container-page pt-5 sm:pt-8">
        <div className="sheet flex flex-col items-start gap-3 p-4 sm:p-[1.625rem]">
          <h1>{t("thanks")}</h1>
          <p>{t("thanksBody")}</p>
          <a
            href={DISCORD_URL}
            target="_blank"
            rel="noreferrer"
            className={buttonClasses({ variant: "secondary" })}
          >
            {t("discord")}
          </a>
        </div>
      </div>
    );
  }

  return (
    <div className="container-page pt-5 sm:pt-8">
      <div className="sheet p-4 sm:p-[1.625rem]">
        <form
          className="flex max-w-measure flex-col gap-6"
          onSubmit={(event) => {
            event.preventDefault();
            void send();
          }}
        >
          <header className="flex flex-col gap-2">
            <h1>{t("title")}</h1>
            <p>
              {t("lead")}{" "}
              <a
                href={DISCORD_URL}
                target="_blank"
                rel="noreferrer"
                className="link"
              >
                {t("discord")}
              </a>
            </p>
          </header>

          <fieldset className="flex flex-col gap-1.5">
            <legend className="mb-2 font-display font-extrabold">
              {t("reasonTitle")}
            </legend>
            {REASONS.map((id) => (
              <div key={id}>
                <label className="flex cursor-pointer items-start gap-2.5">
                  <input
                    type="radio"
                    name="reason"
                    checked={reason === id}
                    onChange={() => setReason(id)}
                    className="mt-1 accent-(--action)"
                  />
                  <span>{t(`reasons.${id}`)}</span>
                </label>
                {reason === id && DETAIL[id] && (
                  <textarea
                    value={detail}
                    onChange={(event) => setDetail(event.target.value)}
                    rows={2}
                    maxLength={1000}
                    aria-label={t(`detail.${DETAIL[id]}`)}
                    placeholder={t(`detail.${DETAIL[id]}`)}
                    className={cn(
                      inputClasses(),
                      "mt-1.5 ml-6 h-auto w-[calc(100%-1.5rem)] rounded-ctl py-2 sm:h-auto",
                    )}
                  />
                )}
              </div>
            ))}
          </fieldset>

          <fieldset>
            <legend className="mb-2 font-display font-extrabold">
              {t("ratingTitle")}
            </legend>
            <div
              className="flex flex-wrap gap-1.5"
              role="radiogroup"
              aria-label={t("ratingTitle")}
            >
              {RATINGS.map((value) => (
                <button
                  key={value}
                  type="button"
                  role="radio"
                  aria-checked={rating === value}
                  onClick={() => setRating(rating === value ? null : value)}
                  className={cn(
                    "h-9 w-10 cursor-pointer rounded-ctl border-2 font-extrabold tabular-nums transition-colors",
                    rating === value
                      ? "border-action-press bg-action text-action-ink"
                      : "border-line bg-chip text-ink hover:border-line-strong",
                  )}
                >
                  {value}
                </button>
              ))}
            </div>
            <p className="mt-1.5 text-fine text-muted">{t("ratingHint")}</p>
          </fieldset>

          <label className="flex flex-col gap-1.5">
            <span className="font-display font-extrabold">
              {t("improvementTitle")}
            </span>
            <textarea
              value={improvement}
              onChange={(event) => setImprovement(event.target.value)}
              rows={3}
              maxLength={2000}
              placeholder={t("improvementHint")}
              className={cn(
                inputClasses(),
                "h-auto rounded-ctl py-2 sm:h-auto",
              )}
            />
          </label>

          <fieldset>
            <legend className="mb-2 font-display font-extrabold">
              {t("returnTitle")}
            </legend>
            <div className="flex gap-5">
              {RETURNS.map((value) => (
                <label
                  key={value}
                  className="flex cursor-pointer items-center gap-2"
                >
                  <input
                    type="radio"
                    name="would-return"
                    checked={wouldReturn === value}
                    onChange={() => setWouldReturn(value)}
                    className="accent-(--action)"
                  />
                  {t(`return.${value}`)}
                </label>
              ))}
            </div>
          </fieldset>

          {status === "failed" && (
            <p role="alert" className="font-bold text-danger">
              {t("failed")}
            </p>
          )}

          <Button
            type="submit"
            disabled={status === "sending" || (!reason && !improvement.trim())}
          >
            {status === "sending" ? t("sending") : t("send")}
          </Button>
        </form>
      </div>
    </div>
  );
}
