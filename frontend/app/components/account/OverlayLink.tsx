"use client";

import { useEffect, useState, useSyncExternalStore } from "react";
import { PageBand, PageBody } from "@/app/components/shell/PageBand";
import { useTranslations } from "next-intl";
import { Button, TextInput, buttonClasses } from "@/app/components/ui";
import {
  ApiError,
  editorApi,
  signInHref,
  type OverlayLinkState,
} from "@/lib/editor-api";
import { refreshAccount, useAccount } from "./account-store";

type Load =
  | { status: "loading" }
  | { status: "missing" }
  | { status: "failed" }
  | { status: "ready"; link: OverlayLinkState };

type Phase = "ask" | "handing" | "fallback" | "done";

const HANDOFF_CHECK_MS = 2000;
const HANDOFF_GIVE_UP_MS = 10_000;

function handToOverlay(port: number, grant: string): void {
  const url = `http://127.0.0.1:${port}/mp-signin?grant=${encodeURIComponent(grant)}`;
  new Image().src = url;
  void fetch(url, { mode: "no-cors", cache: "no-store" }).catch(
    () => undefined,
  );
}

function readLinkId(): string {
  return new URLSearchParams(window.location.search).get("link") ?? "";
}

function noServerLink(): null {
  return null;
}

function staticLocation(): () => void {
  return () => undefined;
}

function phaseFor(link: OverlayLinkState): Phase {
  if (link.status === "claimed") return "done";
  if (link.status === "approved") return link.handoff ? "fallback" : "done";
  return "ask";
}

export function OverlayLink() {
  const t = useTranslations("overlayLink");
  const e = useTranslations("editor");
  const account = useAccount({ eager: true });
  const linkId = useSyncExternalStore(staticLocation, readLinkId, noServerLink);
  const [fetched, setFetched] = useState<Load>({ status: "loading" });
  const [phase, setPhase] = useState<Phase | null>(null);
  const [approving, setApproving] = useState(false);
  const [code, setCode] = useState("");
  const [error, setError] = useState("");

  useEffect(() => {
    if (!linkId) return;
    let current = true;
    editorApi
      .overlayLink(linkId)
      .then((link) => {
        if (current) setFetched({ status: "ready", link });
      })
      .catch((reason: unknown) => {
        if (current)
          setFetched({
            status:
              reason instanceof ApiError && reason.status === 404
                ? "missing"
                : "failed",
          });
      });
    return () => {
      current = false;
    };
  }, [linkId]);

  useEffect(() => {
    if (phase !== "handing" || !linkId) return;
    let current = true;
    const started = Date.now();
    const check = async () => {
      while (current && Date.now() - started < HANDOFF_GIVE_UP_MS) {
        await new Promise((resolve) => setTimeout(resolve, HANDOFF_CHECK_MS));
        const link = await editorApi.overlayLink(linkId).catch(() => null);
        if (!current) return;
        if (link?.status === "claimed") {
          setPhase("done");
          return;
        }
      }
      if (current) setPhase("fallback");
    };
    void check();
    return () => {
      current = false;
    };
  }, [phase, linkId]);

  const load: Load =
    linkId === ""
      ? { status: "missing" }
      : linkId === null
        ? { status: "loading" }
        : fetched;
  const shown: Phase | null =
    load.status === "ready" ? (phase ?? phaseFor(load.link)) : null;

  const approve = async (withCode: boolean) => {
    if (load.status !== "ready" || !linkId) return;
    setApproving(true);
    setError("");
    try {
      const approval = await editorApi.approveOverlayLink(
        linkId,
        withCode ? code : null,
      );
      if (approval.handoff) {
        handToOverlay(approval.handoff.port, approval.handoff.grant);
        setPhase("handing");
      } else {
        setPhase("done");
      }
    } catch (reason) {
      setError(
        reason instanceof ApiError && reason.message
          ? reason.message
          : t("failed"),
      );
    } finally {
      setApproving(false);
    }
  };

  const me = account.status === "signedIn" ? account.me : null;
  const codeForm = (
    <form
      className="flex flex-wrap items-end gap-2.5"
      onSubmit={(event) => {
        event.preventDefault();
        void approve(true);
      }}
    >
      <label className="flex flex-col gap-1 font-bold">
        {t("codeLabel")}
        <TextInput
          value={code}
          onChange={(event) => setCode(event.target.value)}
          autoComplete="off"
          spellCheck={false}
          maxLength={12}
          placeholder="ABC-123"
          className="w-40 uppercase tabular-nums tracking-[0.12em]"
        />
      </label>
      <Button type="submit" disabled={approving || code.trim().length < 6}>
        {t("approve")}
      </Button>
    </form>
  );

  return (
    <>
      <PageBand title={t("title")} />
      <PageBody>
        <div className="flex max-w-measure flex-col items-start gap-3">
          {load.status === "loading" ||
          account.status === "idle" ||
          account.status === "loading" ? (
            <p>{e("loading")}</p>
          ) : load.status === "missing" ? (
            <p>{t("missing")}</p>
          ) : load.status === "failed" ? (
            <p>{t("failed")}</p>
          ) : shown === "done" ? (
            <>
              <p className="text-lead">{t("done")}</p>
              <p className="text-small text-muted">{t("closeTab")}</p>
            </>
          ) : shown === "handing" ? (
            <p className="text-lead" role="status">
              {t("handing")}
            </p>
          ) : load.link.status === "expired" ? (
            <p>{t("expired")}</p>
          ) : shown === "fallback" ? (
            <>
              <p className="text-lead">{t("blocked")}</p>
              {codeForm}
              {error ? <p className="font-bold text-danger">{error}</p> : null}
            </>
          ) : (
            <>
              <p className="text-lead">{t("lead")}</p>
              <p className="rounded-ctl bg-note px-3.5 py-2.5 font-bold">
                {t("warning")}
              </p>
              {me ? (
                <>
                  <p>
                    {e.rich("signedInAs", {
                      name: me.user.username,
                      b: (chunks) => <b className="font-extrabold">{chunks}</b>,
                    })}
                  </p>
                  {load.link.handoff ? (
                    <Button
                      disabled={approving}
                      onClick={() => void approve(false)}
                    >
                      {t("approve")}
                    </Button>
                  ) : (
                    codeForm
                  )}
                </>
              ) : account.status === "unavailable" ? (
                <Button
                  variant="secondary"
                  onClick={() => void refreshAccount()}
                >
                  {e("retry")}
                </Button>
              ) : (
                <a
                  rel="nofollow"
                  href={signInHref(
                    `/overlay-link?link=${encodeURIComponent(linkId ?? "")}`,
                  )}
                  className={buttonClasses()}
                >
                  {e("signIn")}
                </a>
              )}
              {error ? <p className="font-bold text-danger">{error}</p> : null}
              <p className="text-small text-muted">{t("privacy")}</p>
            </>
          )}
        </div>
      </PageBody>
    </>
  );
}
