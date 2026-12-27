"use client";

import { useContext, type ReactNode } from "react";
import { useTranslations } from "next-intl";
import { Button, RuledList, RuledRow, Segmented } from "@/app/components/ui";
import { useSiteFormatter } from "@/i18n/use-site-formatter";
import {
  canResume,
  FEATURE_STATUSES,
  isUnfinished,
  nothingRuns,
  NOTIFY_LEVELS,
  problemsOf,
  serverOf,
  type Feature,
  type HoyolabJob,
  type HoyolabLink,
  type HoyolabSettings,
  type Notify,
  type Reason,
  type TriedCode,
} from "@/lib/hoyolab";
import { pacificDay } from "@/lib/pacific";
import { useLocalMoment } from "./local-moment";
import { useOutcomeText } from "./outcome-text";
import { Notice, ReasonText, ResetTime, StageHeading, StatusTag, type HeadingRef } from "./parts";

const CODES_SHOWN = 20;
const RELINKED: ReadonlySet<string> = new Set([
  "cookies_rejected",
  "no_cookies",
  "no_account",
  "linked_elsewhere",
  "consent_outdated",
  "stopped_too_often",
]);

export type Spot = Feature | "settings" | "resume" | "unlink";

export interface LinkedViewProps {
  headingRef: HeadingRef;
  link: HoyolabLink;
  busy: Spot | null;
  failure: { spot: Spot; reason: Reason } | null;
  asked: readonly HoyolabJob[];
  onSettings: (change: HoyolabSettings) => void;
  onRun: (feature: Feature) => void;
  onResume: () => void;
  onRelink: () => void;
}

function ProblemPanel({
  link,
  busy,
  failure,
  onResume,
  onRelink,
}: Pick<LinkedViewProps, "link" | "busy" | "failure" | "onResume" | "onRelink">) {
  const t = useTranslations("hoyolab.problem");
  const l = useTranslations("hoyolab.linked");
  const problems = problemsOf(link);
  if (problems.length === 0) return null;
  const resumable = canResume(problems);
  const relinkable = problems.some(({ status }) => RELINKED.has(status));
  return (
    <section aria-labelledby="hoyolab-problem" className="flex flex-col items-start gap-3 rounded-callout bg-lantern-wash p-4 sm:p-6">
      <h3 id="hoyolab-problem" className="text-subhead">
        {t("title")}
      </h3>
      {problems.map(({ scope, status }) => (
        <p key={scope} className="max-w-measure">
          {t(`${scope}.${status}`)}
        </p>
      ))}
      <div className="flex w-full flex-wrap gap-3">
        {resumable && (
          <Button className="max-sm:w-full" disabled={busy !== null} aria-busy={busy === "resume"} onClick={onResume}>
            {l("resume")}
          </Button>
        )}
        {relinkable && (
          <Button variant={resumable ? "secondary" : "primary"} className="max-sm:w-full" disabled={busy !== null} onClick={onRelink}>
            {l("relink")}
          </Button>
        )}
      </div>
      {failure?.spot === "resume" && <ReasonText reason={failure.reason} />}
    </section>
  );
}

function FeatureSection({
  title,
  lead,
  status,
  auto,
  disabled,
  onAuto,
  children,
}: {
  title: string;
  lead: string;
  status: string;
  auto: boolean;
  disabled?: boolean;
  onAuto: (on: boolean) => void;
  children: ReactNode;
}) {
  const t = useTranslations("hoyolab");
  const known = FEATURE_STATUSES.find((word) => word === status) ?? "unknown_answer";
  return (
    <section className="flex min-w-0 flex-col items-start gap-4 border-t border-line-strong pt-5">
      <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
        <h3 className="text-subhead">{title}</h3>
        <StatusTag stopped={known !== "active" && known !== "pending"}>
          {known === "active" && !auto ? t("linked.idle") : t(`status.${known}`)}
        </StatusTag>
      </div>
      <p className="max-w-measure text-small text-muted">{lead}</p>
      <div className="flex w-full flex-wrap items-center justify-between gap-3">
        <span aria-hidden className="font-bold">
          {t("linked.auto")}
        </span>
        <Segmented<"on" | "off">
          legend={`${title}: ${t("linked.auto")}`}
          value={auto ? "on" : "off"}
          disabled={disabled}
          onChange={(next) => onAuto(next === "on")}
          options={[
            { value: "on", label: t("linked.on") },
            { value: "off", label: t("linked.off") },
          ]}
          className="w-40"
        />
      </div>
      {children}
    </section>
  );
}

function AskedLines({
  jobs,
  feature,
  shownElsewhere,
}: {
  jobs: readonly HoyolabJob[];
  feature: Feature;
  shownElsewhere: (job: HoyolabJob) => boolean;
}) {
  const describe = useOutcomeText();
  const done = jobs.filter((job) => job.kind === feature && !isUnfinished(job));
  return (
    <div role="status" className={done.every(shownElsewhere) ? "sr-only" : "w-full text-small font-bold"}>
      {done.map((job) => (
        <p key={job.id} className={shownElsewhere(job) ? "sr-only" : "[overflow-wrap:anywhere]"}>
          {job.code ? `${job.code}: ` : ""}
          {describe(feature, job.result)}
        </p>
      ))}
    </div>
  );
}

function CodeList({ codes }: { codes: readonly TriedCode[] }) {
  const t = useTranslations("hoyolab.redeem");
  const format = useSiteFormatter();
  const moment = useLocalMoment();
  const describe = useOutcomeText();
  return (
    <div className="w-full">
      <h4 className="mb-2 font-bold">{t("recent")}</h4>
      {codes.length === 0 ? (
        <p className="text-small text-muted">{t("none")}</p>
      ) : (
        <ul className="border-t border-rule">
          {codes.slice(0, CODES_SHOWN).map((row) => (
            <li key={row.code} className="flex flex-wrap items-baseline justify-between gap-x-4 border-b border-rule py-2 text-small">
              <span translate="no" className="font-bold [overflow-wrap:anywhere]">
                {row.code}
              </span>
              <span>{describe("redeem", row.outcome)}</span>
              <span className="w-full text-fine text-muted">
                {row.triedAt && pacificDay(format, row.triedAt)}
                {!row.final && row.nextTryAt && ` · ${t("nextTry", { time: moment(row.nextTryAt) })}`}
              </span>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

export function LinkedView({
  headingRef,
  link,
  busy,
  failure,
  asked,
  onSettings,
  onRun,
  onResume,
  onRelink,
}: LinkedViewProps) {
  const t = useTranslations("hoyolab");
  const server = useTranslations("server.names");
  const format = useSiteFormatter();
  const moment = useLocalMoment();
  const resetsAt = useContext(ResetTime);
  const { checkin, redeem } = link;
  const inDiscord = link.source === "discord";
  const place = serverOf(link.region);
  const running = (feature: Feature) => link.jobs.some((job) => job.kind === feature && job.source !== "auto" && isUnfinished(job));
  const held = busy !== null || link.manualRunsLeft === 0 || link.pausedUntil !== null;

  return (
    <>
      <div className="flex flex-col gap-2">
        <StageHeading ref={headingRef}>{t("linked.title")}</StageHeading>
        <p className="text-muted">{t(`linked.source.${link.source}`)}</p>
      </div>
      <ProblemPanel link={link} busy={busy} failure={failure} onResume={onResume} onRelink={onRelink} />
      {link.gameUid !== null && (
        <>
          <RuledList className="w-full max-w-measure">
            <RuledRow label={t("linked.uid")}>{link.gameUid}</RuledRow>
            {link.region && <RuledRow label={t("linked.server")}>{place ? server(place) : link.region}</RuledRow>}
            <RuledRow label={t("linked.since")}>{pacificDay(format, link.linkedAt)}</RuledRow>
          </RuledList>
          {nothingRuns(link) && <Notice>{t("linked.nothingRuns")}</Notice>}
          <div className="grid gap-x-16 gap-y-8 lg:grid-cols-2 lg:items-start">
            <FeatureSection
              title={t("checkin.title")}
              lead={t("checkin.lead")}
              status={checkin.status}
              auto={checkin.auto}
              onAuto={(autoCheckin) => onSettings({ autoCheckin })}
            >
              <div className="text-small">
                <p className="font-bold">
                  {checkin.doneToday
                    ? t("checkin.doneToday")
                    : checkin.lastDay
                      ? t("checkin.last", {
                          day: format.dateTime(new Date(`${checkin.lastDay}T00:00:00Z`), { dateStyle: "long", timeZone: "UTC" }),
                        })
                      : t("checkin.never")}
                </p>
                {checkin.auto && checkin.skippedToday && (
                  <p className="font-bold">{t("checkin.skipped", { time: moment(resetsAt) })}</p>
                )}
                {checkin.nextAt && checkin.status === "active" && (
                  <p className="text-muted">{t("checkin.next", { time: moment(checkin.nextAt) })}</p>
                )}
              </div>
              <Button
                variant="secondary"
                className="max-sm:w-full"
                disabled={held || checkin.doneToday || checkin.status !== "active" || running("checkin")}
                aria-busy={running("checkin")}
                onClick={() => onRun("checkin")}
              >
                {t("checkin.now")}
              </Button>
              <AskedLines jobs={asked} feature="checkin" shownElsewhere={() => checkin.doneToday} />
              {failure?.spot === "checkin" && <ReasonText reason={failure.reason} />}
            </FeatureSection>
            <FeatureSection
              title={t("redeem.title")}
              lead={t("redeem.lead")}
              status={redeem.status}
              auto={redeem.auto}
              disabled={!redeem.hasCookies}
              onAuto={(autoRedeem) => onSettings({ autoRedeem })}
            >
              {redeem.hasCookies ? (
                <Button
                  variant="secondary"
                  className="max-sm:w-full"
                  disabled={held || redeem.status !== "active" || running("redeem")}
                  aria-busy={running("redeem")}
                  onClick={() => onRun("redeem")}
                >
                  {t("redeem.now")}
                </Button>
              ) : (
                <>
                  <p className="text-small font-bold">{t(inDiscord ? "redeem.discordOnly" : "redeem.noCookies")}</p>
                  <Button variant="secondary" className="max-sm:w-full" disabled={busy !== null} onClick={onRelink}>
                    {t(inDiscord ? "linked.relinkForCodes" : "linked.relink")}
                  </Button>
                </>
              )}
              <AskedLines
                jobs={asked}
                feature="redeem"
                shownElsewhere={(job) => redeem.codes.some((row) => row.code === job.code && row.outcome === job.result)}
              />
              {failure?.spot === "redeem" && <ReasonText reason={failure.reason} />}
              <CodeList codes={redeem.codes} />
            </FeatureSection>
          </div>
          <p className="text-small text-muted">{t("linked.runsLeft", { count: link.manualRunsLeft })}</p>
        </>
      )}
      <section className="flex flex-col items-start gap-3 border-t border-line-strong pt-6">
        <h3 className="text-subhead">{t("notify.title")}</h3>
        <Segmented<Notify>
          legend={t("notify.title")}
          value={link.notify}
          onChange={(notify) => onSettings({ notify })}
          options={NOTIFY_LEVELS.map((level) => ({ value: level, label: t(`notify.${level}`) }))}
          className="w-full max-w-md"
        />
        {failure?.spot === "settings" && <ReasonText reason={failure.reason} />}
      </section>
    </>
  );
}
