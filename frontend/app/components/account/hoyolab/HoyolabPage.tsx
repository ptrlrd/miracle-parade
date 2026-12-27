"use client";

import { useCallback, useContext, useEffect, useRef, useState, useSyncExternalStore, type ReactNode } from "react";
import { useLocale, useTranslations } from "next-intl";
import { AccountLoading } from "@/app/components/account/AccountFrame";
import { refreshAccount, useAccount } from "@/app/components/account/account-store";
import { SignInView } from "@/app/components/account/SignInView";
import { analyticsTagLoaded, keepAnalyticsOut } from "@/app/components/analytics/AnalyticsTag";
import { PageBand, PageBody } from "@/app/components/shell/PageBand";
import { Button, buttonClasses } from "@/app/components/ui";
import type { Locale } from "@/i18n/locales";
import { getPathname } from "@/i18n/navigation";
import { editorApi } from "@/lib/editor-api";
import {
  isUnfinished,
  NO_CHOICES,
  pollDelay,
  reasonOf,
  stageOf,
  type Feature,
  type HoyolabJob,
  type HoyolabLink,
  type HoyolabStatus,
  type Reason,
  type Stage,
} from "@/lib/hoyolab";
import { HOYOLAB_PATH } from "@/lib/private-paths";
import { LinkedView, type Spot } from "./LinkedView";
import { LinkForm } from "./LinkForm";
import { useLocalMoment } from "./local-moment";
import { Notice, ReasonText, ResetTime, StageHeading, type HeadingRef } from "./parts";
import { UnlinkSection } from "./UnlinkSection";

type Shown = Stage | "relink" | "unlinked" | "unavailable";

function Simple({
  headingRef,
  title,
  body,
  children,
}: {
  headingRef: HeadingRef;
  title: string;
  body: string;
  children?: ReactNode;
}) {
  return (
    <div className="flex flex-col items-start gap-3">
      <StageHeading ref={headingRef}>{title}</StageHeading>
      <p className="max-w-measure">{body}</p>
      {children}
    </div>
  );
}

export function BackLink() {
  const t = useTranslations("hoyolab");
  const locale = useLocale() as Locale;
  return (
    <a
      href={getPathname({ href: "/account#settings", locale })}
      rel="noreferrer"
      className={buttonClasses({ variant: "secondary" })}
    >
      {t("back")}
    </a>
  );
}

function WorkerNotices({ status }: { status: HoyolabStatus }) {
  const t = useTranslations("hoyolab.worker");
  const moment = useLocalMoment();
  const { worker, link } = status;
  if (worker.pausedUntil) return <Notice>{t("paused", { time: moment(worker.pausedUntil) })}</Notice>;
  if (!worker.online) return <Notice>{t("offline")}</Notice>;
  if (link?.pausedUntil) return <Notice>{t("linkPaused", { time: moment(link.pausedUntil) })}</Notice>;
  return null;
}

export function LimitedStage({ headingRef, link }: { headingRef: HeadingRef; link: HoyolabLink }) {
  const t = useTranslations("hoyolab.limited");
  const moment = useLocalMoment();
  const resetsAt = useContext(ResetTime);
  const own = link.jobs.some((job) => job.kind === "verify" && isUnfinished(job) && job.result === "daily_limit");
  return (
    <Simple headingRef={headingRef} title={t("title")} body={t(own ? "own" : "shared", { time: moment(resetsAt) })}>
      {link.notify !== "off" && <p className="max-w-measure">{t("message")}</p>}
    </Simple>
  );
}

function currentJobs(asked: readonly HoyolabJob[], jobs: readonly HoyolabJob[]): HoyolabJob[] {
  return asked.map((job) => jobs.find((live) => live.id === job.id) ?? job);
}

export function HoyolabPanel() {
  const t = useTranslations("hoyolab");
  const [status, setStatus] = useState<HoyolabStatus | null>(null);
  const [misses, setMisses] = useState(0);
  const [view, setView] = useState<"relink" | "unlinked" | null>(null);
  const [busy, setBusy] = useState<Spot | null>(null);
  const [failure, setFailure] = useState<{ spot: Spot; reason: Reason } | null>(null);
  const [asked, setAsked] = useState<HoyolabJob[]>([]);
  const heading = useRef<HTMLHeadingElement>(null);
  const lastStage = useRef<Shown | null>(null);
  const waitingSince = useRef<number | null>(null);
  const turn = useRef(0);

  const load = useCallback(async () => {
    const mine = ++turn.current;
    try {
      const found = await editorApi.hoyolabStatus();
      if (mine === turn.current) {
        setStatus(found);
        setMisses(0);
      }
    } catch (error) {
      if (mine !== turn.current) return;
      if (reasonOf(error) === "signed_out") void refreshAccount();
      else setMisses((count) => count + 1);
    }
  }, []);

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect
    void load();
    return () => {
      turn.current += 1;
    };
  }, [load]);

  useEffect(() => {
    if (!status) return;
    const waited = waitingSince.current === null ? 0 : Date.now() - waitingSince.current;
    const delay = pollDelay(status, waited);
    if (delay === null) {
      waitingSince.current = null;
      return;
    }
    waitingSince.current ??= Date.now();
    const ask = () => {
      if (document.hidden) document.addEventListener("visibilitychange", ask, { once: true });
      else void load();
    };
    const timer = window.setTimeout(ask, delay);
    return () => {
      window.clearTimeout(timer);
      document.removeEventListener("visibilitychange", ask);
    };
  }, [status, misses, load]);

  const stage: Shown | null = view ?? (status ? stageOf(status) : misses > 0 ? "unavailable" : null);

  useEffect(() => {
    if (stage && lastStage.current && stage !== lastStage.current) heading.current?.focus();
    if (stage) lastStage.current = stage;
  }, [stage]);

  const show = (next: HoyolabStatus) => {
    turn.current += 1;
    setStatus(next);
  };

  const act = async (spot: Spot, action: () => Promise<void>) => {
    setBusy(spot);
    setFailure(null);
    try {
      await action();
    } catch (error) {
      const reason = reasonOf(error);
      setFailure({ spot, reason });
      if (reason === "signed_out") void refreshAccount();
      else if (spot !== "unlink") void load();
    } finally {
      setBusy(null);
    }
  };

  const run = (feature: Feature) =>
    act(feature, async () => {
      const { jobs } = await (feature === "checkin" ? editorApi.checkInHoyolab() : editorApi.redeemHoyolab());
      setAsked((before) => [...before.filter((job) => job.kind !== feature), ...jobs]);
      await load();
    });

  const unlink = () =>
    act("unlink", async () => {
      await editorApi.unlinkHoyolab();
      turn.current += 1;
      setStatus((before) => before && { ...before, link: null });
      setAsked([]);
      setView("unlinked");
    });

  const link = status?.link ?? null;
  const askedNow = currentJobs(asked, link?.jobs ?? []);
  const live =
    stage === "checking"
      ? t("checking.live")
      : askedNow.some((job) => job.kind === "checkin" && isUnfinished(job))
        ? t("checkin.live")
        : askedNow.some((job) => job.kind === "redeem" && isUnfinished(job))
          ? t("redeem.live")
          : "";
  const unlinkSection = (
    <UnlinkSection
      busy={busy === "unlink"}
      failure={failure?.spot === "unlink" ? failure.reason : null}
      onUnlink={() => void unlink()}
    />
  );

  if (!stage) return <AccountLoading label={t("loading")} />;
  return (
    <ResetTime.Provider value={status?.worker.resetsAt ?? null}>
      <p role="status" className={live && stage === "linked" ? "text-small font-bold" : "sr-only"}>
        {live}
      </p>
      {status && link && (stage === "linked" || stage === "checking" || stage === "limited") && <WorkerNotices status={status} />}
      {stage === "unavailable" && (
        <Simple headingRef={heading} title={t("unavailable.title")} body={t("unavailable.body")}>
          <Button variant="secondary" onClick={() => void load()}>
            {t("unavailable.retry")}
          </Button>
        </Simple>
      )}
      {stage === "closed" && (
        <Simple headingRef={heading} title={t("closed.title")} body={t("closed.body")}>
          <BackLink />
        </Simple>
      )}
      {stage === "unlinked" && (
        <Simple headingRef={heading} title={t("unlinked.title")} body={t("unlinked.body")}>
          <div className="flex flex-wrap gap-3">
            <BackLink />
            {status?.available && (
              <Button variant="quiet" onClick={() => setView(null)}>
                {t("unlinked.again")}
              </Button>
            )}
          </div>
        </Simple>
      )}
      {(stage === "form" || stage === "relink") && (
        <LinkForm
          headingRef={heading}
          initial={link ? { ...NO_CHOICES, autoCheckin: link.checkin.auto, autoRedeem: link.redeem.auto } : NO_CHOICES}
          notify={link?.notify}
          onLinked={(next) => {
            show(next);
            setAsked([]);
            setFailure(null);
            setView(null);
          }}
          onSignedOut={() => void refreshAccount()}
          onCancel={stage === "relink" ? () => setView(null) : undefined}
        />
      )}
      {stage === "checking" && (
        <Simple headingRef={heading} title={t("checking.title")} body={t("checking.body")}>
          {link?.jobs.some((job) => job.kind === "verify" && job.state === "failed") && (
            <p className="max-w-measure font-bold">{t("checking.again")}</p>
          )}
        </Simple>
      )}
      {stage === "limited" && link && <LimitedStage headingRef={heading} link={link} />}
      {stage === "unreached" && (
        <Simple headingRef={heading} title={t("unreached.title")} body={t("unreached.body")}>
          <Button
            disabled={busy !== null}
            aria-busy={busy === "resume"}
            onClick={() => void act("resume", async () => show(await editorApi.resumeHoyolab()))}
          >
            {t("unreached.retry")}
          </Button>
          {failure?.spot === "resume" && <ReasonText reason={failure.reason} />}
        </Simple>
      )}
      {stage === "stopped" && <Simple headingRef={heading} title={t("stopped.title")} body={t("stopped.body")} />}
      {stage === "linked" && link && (
        <LinkedView
          headingRef={heading}
          link={link}
          busy={busy}
          failure={failure}
          asked={askedNow}
          onSettings={(change) => void act("settings", async () => show(await editorApi.changeHoyolab(change)))}
          onRun={(feature) => void run(feature)}
          onResume={() => void act("resume", async () => show(await editorApi.resumeHoyolab()))}
          onRelink={() => setView("relink")}
        />
      )}
      {link && stage !== "relink" && stage !== "unlinked" && unlinkSection}
    </ResetTime.Provider>
  );
}

const never = () => () => {};
const withoutAnalytics = () => !analyticsTagLoaded();

export function HoyolabPage() {
  const t = useTranslations("hoyolab");
  const a = useTranslations("account");
  const e = useTranslations("editor");
  const account = useAccount({ eager: true });
  const clean = useSyncExternalStore(never, withoutAnalytics, () => false);
  const me = account.status === "signedIn" ? account.me : null;

  useEffect(() => {
    keepAnalyticsOut();
    if (analyticsTagLoaded()) window.location.reload();
  }, []);

  const waiting = !clean || account.status === "idle" || account.status === "loading";

  return (
    <>
      <PageBand title={t("title")} lead={t("lead")} crumb={{ href: "/account#settings", label: t("back") }} />
      <PageBody className="min-h-[calc(100svh-17.5rem)]">
        {waiting ? (
          <AccountLoading label={t("loading")} />
        ) : me ? (
          <HoyolabPanel key={me.user.id} />
        ) : account.status === "unavailable" ? (
          <div className="flex flex-col items-start gap-3">
            <p>{a("unavailable")}</p>
            <Button variant="secondary" onClick={() => void refreshAccount()}>
              {e("retry")}
            </Button>
          </div>
        ) : (
          <SignInView next={HOYOLAB_PATH} />
        )}
      </PageBody>
    </>
  );
}
