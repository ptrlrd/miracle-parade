"use client";

import { useEffect, useId, useRef, useState, type FormEvent } from "react";
import dynamic from "next/dynamic";
import { useTranslations } from "next-intl";
import { usePieceIndex } from "@/app/components/blueprints/BlueprintParts";
import { PieceSearch } from "@/app/components/blueprints/BlueprintForm";
import { settledManifest } from "@/app/components/character/manifest-store";
import { Notice } from "@/app/components/contribute/shared";
import { PieceList } from "@/app/components/profile/ProfileParts";
import { MarketShareCard } from "@/app/components/tools/MarketShareCard";
import { rememberMarketToken, useMarketMemory, useMinuteClock } from "@/app/components/tools/market-store";
import { Button, Select, TextInput, buttonClasses } from "@/app/components/ui";
import { StarCodeInput } from "@/app/components/ui/StarCodeInput";
import { ImportNotice, useAnonymousImportAvailable, useImportRunner } from "@/app/components/ui/UidImport";
import type { Look } from "@/lib/character";
import { SERVERS } from "@/lib/daily-reset";
import {
  EMPTY_DRAFT,
  bodyFromState,
  checkDraft,
  daysLeft,
  draftFromPreview,
  draftFromState,
  PASSPORT_KEEP_DAYS,
  portraitDue,
  type PassportDraft,
} from "@/lib/anonymous-passport";
import {
  ApiError,
  editorApi,
  signInHref,
  type AnonymousPassportBody,
  type AnonymousPassportState,
} from "@/lib/editor-api";
import { retargetStarCode } from "@/lib/friend-card";
import type { SaveOutcome } from "@/lib/latest-saver";
import { passportStamp } from "@/lib/passport-stamp";
import { PLAYER_NAME_MAX } from "@/lib/player-profile";
import { readRecipe } from "@/lib/passport-recipe";
import { cardThemeId, type CardThemeId } from "@/lib/share-card/card-themes";
import { passportCardPath, type MarketCardFormat } from "@/lib/share-card/market";
import { importOutcome, savedLookFromPreview, starCodeShownServer, type ImportField } from "@/lib/uid-import";
import { PLANET_NAME_MAX } from "@/app/components/planet/my-planet";

const PortraitCapture = dynamic(() => import("./PortraitCapture").then((loaded) => loaded.PortraitCapture), {
  ssr: false,
});

type Wrong = "name" | "uid" | "starCode";
type Capture = "idle" | "drawing" | "failed" | "off";
const FRIENDS_MAX = 3;
const NEIGHBOR_KINDS = ["neighbor"] as const;

function NeighborPick({
  label,
  hint,
  find,
  placeholder,
  refs,
  max,
  onChange,
}: {
  label: string;
  hint: string;
  find: string;
  placeholder: string;
  refs: string[];
  max: number;
  onChange: (next: string[]) => void;
}) {
  const index = usePieceIndex();
  return (
    <div className="flex min-w-0 flex-col gap-2 sm:col-span-2" role="group" aria-label={label}>
      <div className="flex flex-col gap-1">
        <span className="text-small font-bold">{label}</span>
        <span className="text-fine text-muted">{hint}</span>
      </div>
      {refs.length > 0 && (
        <PieceList refs={refs} index={index} onRemove={(ref) => onChange(refs.filter((each) => each !== ref))} />
      )}
      {refs.length < max && (
        <PieceSearch
          kinds={NEIGHBOR_KINDS}
          label={find}
          placeholder={placeholder}
          exclude={refs}
          invalid={false}
          onAdd={(ref) => onChange([...refs, ref].slice(0, max))}
        />
      )}
    </div>
  );
}

export function AnonymousMaker() {
  const t = useTranslations("passportMaker");
  const imp = useTranslations("uidImport");
  const serverName = useTranslations("server.names");
  const id = useId();
  const memory = useMarketMemory();
  const clock = useMinuteClock();
  const importAvailable = useAnonymousImportAvailable();
  const ready = memory !== null;
  const token = memory?.token ?? "";
  const tokenRef = useRef(token);
  useEffect(() => {
    tokenRef.current = token;
  });
  const [state, setState] = useState<AnonymousPassportState | null>(null);
  const [looked, setLooked] = useState(false);
  const [draft, setDraft] = useState<PassportDraft>(EMPTY_DRAFT);
  const [wrong, setWrong] = useState<Wrong | null>(null);
  const [saving, setSaving] = useState(false);
  const [importing, setImporting] = useState(false);
  const [problem, setProblem] = useState("");
  const [saved, setSaved] = useState(false);
  const [staged, setStaged] = useState<Look | null>(null);
  const [capture, setCapture] = useState<Capture>("idle");
  const [removing, setRemoving] = useState(false);
  const [photoProblem, setPhotoProblem] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState<"idle" | "asking" | "failed" | "done">("idle");

  useEffect(() => {
    if (!ready) return;
    const key = tokenRef.current;
    if (!key) {
      setLooked(true);
      return;
    }
    let current = true;
    editorApi
      .anonymousPassport(key)
      .then((answer) => {
        if (!current) return;
        setState(answer.passport);
        if (answer.passport) setDraft(draftFromState(answer.passport));
      })
      .catch(() => undefined)
      .finally(() => current && setLooked(true));
    return () => {
      current = false;
    };
  }, [ready]);

  const change = (changes: Partial<PassportDraft>, keepLook = true) => {
    setDraft((now) => ({ ...now, ...changes }));
    setSaved(false);
    setConfirmDelete("idle");
    if (!keepLook) setStaged(null);
  };

  const { phase, run, undo } = useImportRunner({
    anonymous: true,
    onBusy: setImporting,
    stamp: JSON.stringify([draft, staged !== null]),
    onImport: async (preview) => {
      const before = { draft, staged };
      const hasPieces = preview.look.pieces.length + preview.dropped.pieces > 0;
      const studio = hasPieces ? await settledManifest() : null;
      const unread = hasPieces && studio?.status !== "ready";
      const made = studio?.status === "ready" ? savedLookFromPreview(studio.manifest, preview, null) : null;
      setDraft(draftFromPreview(draft, preview));
      setStaged(made ? made.look : null);
      setCapture("idle");
      setWrong(null);
      setSaved(false);
      setProblem("");
      const uses: ImportField[] = ["name", "server", "planet", "neighbors"];
      if (made) uses.push("look");
      const lookLeft = unread ? 0 : made ? made.left : preview.look.pieces.length + preview.dropped.pieces;
      return importOutcome(preview, uses, {
        left: preview.dropped.neighbors + lookLeft,
        leftBy: { neighbors: preview.dropped.neighbors, pieces: lookLeft },
        overlap: made?.overlap,
        lookUnread: unread,
        undo: () => {
          setDraft(before.draft);
          setStaged(before.staged);
        },
      });
    },
  });

  async function persist(body: AnonymousPassportBody): Promise<AnonymousPassportState | null> {
    try {
      const result = await editorApi.saveAnonymousPassport(body, tokenRef.current);
      if (result.token) {
        rememberMarketToken(result.token);
        tokenRef.current = result.token;
      }
      setState(result.passport);
      return result.passport;
    } catch (error) {
      setProblem(error instanceof ApiError && error.status === 429 ? t("errors.limited") : t("errors.failed"));
      return null;
    }
  }

  async function submit(event: FormEvent) {
    event.preventDefault();
    if (saving || importing) return;
    const checked = checkDraft(draft, state?.player.starCode);
    if (!checked.ok) {
      setWrong(checked.field);
      setSaved(false);
      return;
    }
    setWrong(null);
    setProblem("");
    setSaving(true);
    const passport = await persist(checked.body);
    setSaving(false);
    if (!passport) return;
    setSaved(true);
    setPhotoProblem(false);
    if (portraitDue(staged !== null, passport)) setCapture("drawing");
    else if (staged !== null && !passport.photosAvailable) setCapture("off");
    else setCapture("idle");
  }

  async function quick(changes: Partial<Pick<AnonymousPassportBody, "showUid" | "shape" | "theme">>) {
    if (!state) return null;
    return persist(bodyFromState(state, changes));
  }

  async function removePicture() {
    setRemoving(true);
    setPhotoProblem(false);
    try {
      setState((await editorApi.removeAnonymousPassportPhoto(tokenRef.current)).passport);
      setStaged(null);
    } catch {
      setPhotoProblem(true);
    } finally {
      setRemoving(false);
    }
  }

  async function deletePassport() {
    try {
      await editorApi.deleteAnonymousPassport(tokenRef.current);
      setState(null);
      setDraft(EMPTY_DRAFT);
      setStaged(null);
      setCapture("idle");
      setSaved(false);
      setConfirmDelete("done");
    } catch {
      setConfirmDelete("failed");
    }
  }

  const label = "flex min-w-0 flex-col gap-1 text-small font-bold";
  const hint = (shown: boolean, text: string) => (
    <span role={shown ? "alert" : undefined} className={shown ? "text-fine font-bold text-danger" : "text-fine font-normal text-muted"}>
      {text}
    </span>
  );
  const remaining = state && clock !== null ? daysLeft(state.expiresAt, clock) : null;
  const busy = saving || importing;

  if (!ready || !looked) {
    return <div aria-hidden className="min-h-40 rounded-ctl bg-raise" />;
  }

  return (
    <section id="make-passport" aria-labelledby={`${id}-title`} className="flex scroll-mt-24 flex-col gap-4">
      <div>
        <h2 id={`${id}-title`}>{t("title")}</h2>
        <p className="mt-1 max-w-measure text-small text-muted">{t("lead")}</p>
        <p className="mt-1 max-w-measure text-fine text-muted">{t("keep", { days: PASSPORT_KEEP_DAYS })}</p>
      </div>
      <div className="grid items-start gap-6 lg:grid-cols-[minmax(0,1fr)_minmax(0,22rem)] lg:gap-10">
        <form onSubmit={(event) => void submit(event)} noValidate className="flex w-full max-w-[44rem] flex-col gap-3">
          <div className="grid gap-3 sm:grid-cols-2">
            <div className={`${label} sm:col-span-2`}>
              <label htmlFor={`${id}-uid`}>{t("fields.uid")}</label>
              <div className="flex items-start gap-2">
                <TextInput
                  id={`${id}-uid`}
                  className="min-w-0 flex-1"
                  value={draft.uid}
                  onChange={(event) => change({ uid: event.target.value }, event.target.value === draft.uid)}
                  onKeyDown={(event) => {
                    if (event.key !== "Enter" || !importAvailable) return;
                    event.preventDefault();
                    if (!busy) void run(draft.uid);
                  }}
                  inputMode="numeric"
                  pattern="[0-9]*"
                  maxLength={12}
                  autoComplete="off"
                  spellCheck={false}
                  aria-invalid={wrong === "uid"}
                  aria-describedby={`${id}-uid-hint`}
                />
                {importAvailable && (
                  <Button type="button" className="min-h-11 flex-none" disabled={busy} onClick={() => void run(draft.uid)}>
                    {importing ? imp("loading") : imp("button")}
                  </Button>
                )}
              </div>
              <span id={`${id}-uid-hint`}>{hint(wrong === "uid", wrong === "uid" ? t("errors.uid") : t("fields.uidHint"))}</span>
              <ImportNotice phase={phase} onUndo={undo} />
            </div>
            <label className={label}>
              {t("fields.name")}
              <TextInput
                value={draft.name}
                onChange={(event) => {
                  change({ name: event.target.value });
                  if (wrong === "name") setWrong(null);
                }}
                maxLength={PLAYER_NAME_MAX}
                autoComplete="off"
                aria-invalid={wrong === "name"}
              />
              {wrong === "name" && hint(true, t("errors.name"))}
            </label>
            <label className={label}>
              {t("fields.planetName")}
              <TextInput
                value={draft.planetName}
                onChange={(event) => change({ planetName: event.target.value })}
                maxLength={PLANET_NAME_MAX}
                autoComplete="off"
              />
            </label>
            <label className={label}>
              {t("fields.server")}
              <Select
                value={draft.server}
                onChange={(event) =>
                  change({ server: event.target.value, starCode: retargetStarCode(draft.starCode, event.target.value) })
                }
              >
                <option value="">{t("fields.serverNone")}</option>
                {SERVERS.map((server) => (
                  <option key={server} value={server}>
                    {serverName(server)}
                  </option>
                ))}
              </Select>
            </label>
            <label className={label}>
              {t("fields.starCode")}
              <StarCodeInput
                value={draft.starCode}
                server={starCodeShownServer(draft.starCode, draft.server)}
                onCode={(code, server) => {
                  change({ starCode: code, server: server ?? draft.server });
                  if (wrong === "starCode") setWrong(null);
                }}
                aria-invalid={wrong === "starCode"}
              />
              {hint(wrong === "starCode", wrong === "starCode" ? t("errors.starCode") : t("fields.starCodeHint"))}
            </label>
            <NeighborPick
              label={t("fields.favorite")}
              hint={t("fields.favoriteHint")}
              find={t("fields.find")}
              placeholder={t("fields.placeholder")}
              refs={draft.neighbor ? [draft.neighbor] : []}
              max={1}
              onChange={(next) => change({ neighbor: next[0] ?? "" })}
            />
            <NeighborPick
              label={t("fields.friends")}
              hint={t("fields.friendsHint")}
              find={t("fields.find")}
              placeholder={t("fields.placeholder")}
              refs={draft.friends}
              max={FRIENDS_MAX}
              onChange={(next) => change({ friends: next })}
            />
          </div>
          <div className="flex flex-wrap items-center gap-3">
            <Button type="submit" className="min-h-11" disabled={busy}>
              {saving ? t("saving") : t("save")}
            </Button>
            <span role="status" className="text-small text-muted">
              {saved ? t("saved") : ""}
            </span>
          </div>
          {problem && <Notice tone="error">{problem}</Notice>}
        </form>
        <div className="flex min-w-0 max-w-[34rem] flex-col gap-3">
          {state ? (
            <>
              <MarketShareCard
                name={state.token}
                heading={false}
                cardPath={(format) => passportCardPath(state.token, format)}
                stamp={passportStamp([state.showUid, state.photo, state.kind, state.shape, state.theme, state.friends.join(), JSON.stringify(state.player)])}
                kind={state.kind}
                photo={state.photo}
                recipe={readRecipe(state.recipe)}
                onPhotoChange={() => undefined}
                shape={{
                  value: state.shape,
                  onChange: async (shape: MarketCardFormat) => (await quick({ shape })) !== null,
                }}
                theme={{
                  value: cardThemeId(state.theme),
                  onChange: async (theme: CardThemeId): Promise<SaveOutcome> => {
                    const next = await quick({ theme });
                    return next ? "saved" : "retry";
                  },
                }}
                uid={{
                  available: state.hasUid,
                  shown: state.showUid,
                  onChange: async (shown) => (await quick({ showUid: shown })) !== null,
                }}
                photoControls={
                  <div className="flex flex-col gap-2">
                    <p className="text-small font-bold">{t("portrait.title")}</p>
                    {capture === "drawing" && staged && (
                      <>
                        <p role="status" className="text-fine font-bold text-muted">
                          {t("portrait.drawing")}
                        </p>
                        <PortraitCapture
                          look={staged}
                          token={token}
                          onSaved={(passport) => setState(passport)}
                          onFail={(reason) => {
                            setCapture(reason === "off" ? "off" : "failed");
                            setStaged(null);
                          }}
                        />
                      </>
                    )}
                    {state.photo ? (
                      <div className="flex flex-wrap items-center gap-2">
                        {/* eslint-disable-next-line @next/next/no-img-element */}
                        <img
                          src={state.photo}
                          alt={t("portrait.alt")}
                          width={72}
                          height={101}
                          className="aspect-[5/7] h-[6.3rem] w-[4.5rem] rounded-ctl border-2 border-line object-cover"
                        />
                        <div className="flex min-w-0 flex-1 flex-col items-start gap-1">
                          <p className="text-fine text-muted">{t("portrait.character")}</p>
                          <Button variant="quiet" size="sm" className="min-h-11!" disabled={removing} onClick={() => void removePicture()}>
                            {t("portrait.remove")}
                          </Button>
                        </div>
                      </div>
                    ) : (
                      capture !== "drawing" && (
                        <p className="text-fine text-muted">
                          {capture === "failed"
                            ? t("portrait.failed")
                            : capture === "off"
                              ? t("portrait.off")
                              : t("portrait.neighbor")}
                        </p>
                      )
                    )}
                    {photoProblem && (
                      <p role="alert" className="text-fine font-bold text-danger">
                        {t("portrait.removeFailed")}
                      </p>
                    )}
                    <p className="text-fine text-muted">
                      {t("signIn.pose")} {t("signIn.more")}
                    </p>
                    <a
                      rel="nofollow"
                      href={signInHref("/tools/passport")}
                      className={buttonClasses({ variant: "secondary", size: "sm" })}
                    >
                      {t("signIn.button")}
                    </a>
                  </div>
                }
              />
              {remaining !== null && <p className="text-fine text-muted">{t("expires", { count: remaining, days: PASSPORT_KEEP_DAYS })}</p>}
              <div className="flex flex-wrap items-center gap-2">
                {confirmDelete === "asking" ? (
                  <>
                    <Button variant="secondary" size="sm" className="min-h-11!" onClick={() => void deletePassport()}>
                      {t("delete.confirm")}
                    </Button>
                    <Button variant="quiet" size="sm" className="min-h-11!" onClick={() => setConfirmDelete("idle")}>
                      {t("delete.cancel")}
                    </Button>
                  </>
                ) : (
                  <Button variant="quiet" size="sm" className="min-h-11!" onClick={() => setConfirmDelete("asking")}>
                    {t("delete.button")}
                  </Button>
                )}
              </div>
              {confirmDelete === "failed" && <Notice tone="error">{t("delete.failed")}</Notice>}
            </>
          ) : (
            confirmDelete === "done" && <Notice tone="done">{t("delete.done")}</Notice>
          )}
        </div>
      </div>
    </section>
  );
}
