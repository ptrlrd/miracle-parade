"use client";

import { StarCodeInput } from "@/app/components/ui/StarCodeInput";
import { useId, useState, type FormEvent } from "react";
import { Notice } from "@/app/components/contribute/shared";
import { PLANET_NAME_MAX, setPlanetName, usePlanetName } from "@/app/components/planet/my-planet";
import { setProfile } from "@/app/components/blueprints/social-store";
import { editorApi } from "@/lib/editor-api";
import { readCharacter, setCharacter } from "@/app/components/character/character-store";
import { settledManifest } from "@/app/components/character/manifest-store";
import type { Look } from "@/lib/character";
import { useTranslations } from "next-intl";
import { Button, Select, TextInput } from "@/app/components/ui";
import { SERVERS, isServer } from "@/lib/daily-reset";
import { retargetStarCode, starCodeServer } from "@/lib/friend-card";
import {
  PLAYER_NAME_MAX,
  checkPlayerDraft,
  type PlayerField,
  type PlayerProfile,
} from "@/lib/player-profile";
import { ImportNotice, useImportAvailable, useImportRunner } from "@/app/components/ui/UidImport";
import {
  friendsFromPreview,
  importOutcome,
  starCodeConflict,
  starCodeShownServer,
  planetFromPreview,
  playerFromPreview,
  savedLookFromPreview,
  type ImportField,
} from "@/lib/uid-import";
import { CardPhotoNote, usePhotoState } from "./CardPhotoNote";
import { BestFriendsField } from "./BestFriendsField";
import { setPlayer, usePlayer } from "./player-store";

export const PLAYER_NAME_FIELD = "player-name-field";

type Draft = Record<keyof PlayerProfile, string>;
type Staged = {
  planet: string | null;
  friends: string[] | null;
  look: { look: Look; worn: number; replaces: boolean } | null;
};

const NOTHING_STAGED: Staged = { planet: null, friends: null, look: null };
const FRIEND_SAVE_ATTEMPTS = 4;
const FRIEND_SAVE_WAIT = 1500;

async function saveFriends(friends: string[]): Promise<boolean> {
  for (let attempt = 0; attempt < FRIEND_SAVE_ATTEMPTS; attempt += 1) {
    try {
      setProfile((await editorApi.saveNeighbors(friends)).profile);
      return true;
    } catch {
      await new Promise((resolve) => setTimeout(resolve, FRIEND_SAVE_WAIT));
    }
  }
  return false;
}

export function PlayerForm() {
  const t = useTranslations("account.player");
  const imp = useTranslations("uidImport");
  const serverName = useTranslations("server.names");
  const uid = useId();
  const player = usePlayer();
  const importAvailable = useImportAvailable();
  const [edit, setEdit] = useState<{ base: PlayerProfile; draft: Draft } | null>(null);
  const [wrong, setWrong] = useState<PlayerField | null>(null);
  const [importedServer, setImportedServer] = useState<string | null>(null);
  const [saved, setSaved] = useState(false);
  const [staged, setStaged] = useState<Staged>(NOTHING_STAGED);
  const [importing, setImporting] = useState(false);
  const [saving, setSaving] = useState(false);
  const [friendsFailed, setFriendsFailed] = useState(false);
  const planet = usePlanetName();
  const [updateLook, setUpdateLook] = useState(true);
  const [lookSaved, setLookSaved] = useState(false);
  const [photoRefreshed, setPhotoRefreshed] = useState(false);
  const [photoState, setRetake] = usePhotoState();
  const draft: Draft = edit && edit.base === player ? edit.draft : player;
  const codeMismatch = importedServer !== null && starCodeConflict(draft.starCode, draft.server) !== null;
  const { phase, run, undo } = useImportRunner({
    onImport: async (preview) => {
      const before = { edit, staged };
      const friends = friendsFromPreview(preview);
      const hasPieces = preview.look.pieces.length + preview.dropped.pieces > 0;
      const studio = hasPieces ? await settledManifest() : null;
      const unread = hasPieces && studio?.status !== "ready";
      const look =
        studio?.status === "ready"
          ? savedLookFromPreview(studio.manifest, preview, readCharacter())
          : null;
      const imported = playerFromPreview(draft, preview);
      setEdit({ base: player, draft: imported });
      setImportedServer(starCodeConflict(imported.starCode, imported.server) ? imported.server : null);
      setStaged({
        planet: preview.planet ? planetFromPreview(preview, planet, PLANET_NAME_MAX) : null,
        friends: friends.length > 0 ? friends : null,
        look: look ? { look: look.look, worn: look.worn, replaces: look.replaced } : null,
      });
      setUpdateLook(true);
      setLookSaved(false);
      setWrong(null);
      setSaved(false);
      setFriendsFailed(false);
      const uses: ImportField[] = ["name", "server", "planet", "neighbors"];
      const lookLeft = unread
        ? 0
        : look
          ? look.left
          : preview.look.pieces.length + preview.dropped.pieces;
      if (look) uses.push("look");
      return importOutcome(preview, uses, {
        left: preview.dropped.neighbors + lookLeft,
        leftBy: { neighbors: preview.dropped.neighbors, pieces: lookLeft },
        overlap: look?.overlap,
        lookUnread: unread,
        undo: () => {
          setImportedServer(null);
          setEdit(before.edit);
          setStaged(before.staged);
        },
      });
    },
    stamp: JSON.stringify([draft, staged]),
    onBusy: setImporting,
  });
  const labelClasses = "flex min-w-0 flex-col gap-1 text-small font-bold";

  const set = (field: keyof PlayerProfile) => (event: { target: { value: string } }) => {
    setEdit({ base: player, draft: { ...draft, [field]: event.target.value } });
    setSaved(false);
    if (wrong === field) setWrong(null);
  };

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    if (importing || saving) return;
    const checked = checkPlayerDraft(draft, player.starCode);
    if (codeMismatch) {
      setWrong("starCode");
      setSaved(false);
      return;
    }
    if (!checked.ok) {
      setWrong(checked.field);
      setSaved(false);
      return;
    }
    setPlayer(checked.player);
    if (staged.planet !== null) setPlanetName(staged.planet);
    if (staged.look && updateLook) setCharacter(staged.look.look);
    setLookSaved(Boolean(staged.look && updateLook));
    setPhotoRefreshed(false);
    const friends = staged.friends;
    setEdit(null);
    setStaged(friends ? { ...NOTHING_STAGED, friends } : NOTHING_STAGED);
    setWrong(null);
    setFriendsFailed(false);
    setSaved(true);
    if (friends) await commitFriends(friends);
  };

  const commitFriends = async (friends: string[]) => {
    setSaving(true);
    const ok = await saveFriends(friends);
    setSaving(false);
    setFriendsFailed(!ok);
    if (ok) setStaged((now) => (now.friends === friends ? { ...now, friends: null } : now));
  };

  return (
    <form
      onSubmit={(event) => void submit(event)}
      noValidate
      aria-labelledby={`${uid}-title`}
      className="flex w-full max-w-[44rem] flex-col gap-3"
    >
      <div>
        <h2 id={`${uid}-title`}>{t("title")}</h2>
        <p className="mt-1 max-w-measure text-small text-muted">{t("lead")}</p>
      </div>
      <div className="grid gap-3 sm:grid-cols-2">
        <div className={`${labelClasses} sm:col-span-2`}>
          <label htmlFor={`${uid}-uid`}>{t("uid")}</label>
          <div className="flex items-start gap-2">
            <TextInput
              id={`${uid}-uid`}
              className="min-w-0 flex-1"
              value={draft.uid}
              onChange={set("uid")}
              onKeyDown={(event) => {
                if (event.key !== "Enter" || !importAvailable) return;
                event.preventDefault();
                if (!saving) void run(draft.uid);
              }}
              inputMode="numeric"
              pattern="[0-9]*"
              maxLength={12}
              autoComplete="off"
              spellCheck={false}
              aria-invalid={wrong === "uid"}
              aria-describedby={`${uid}-uid-hint`}
            />
            {importAvailable && (
              <Button
                type="button"
                className="min-h-11 flex-none"
                disabled={importing || saving}
                onClick={() => void run(draft.uid)}
              >
                {importing ? imp("loading") : imp("button")}
              </Button>
            )}
          </div>
          <span
            id={`${uid}-uid-hint`}
            role={wrong === "uid" ? "alert" : undefined}
            className={wrong === "uid" ? "text-fine font-bold text-danger" : "text-fine font-normal text-muted"}
          >
            {importAvailable && wrong !== "uid" ? imp("hints.player") : t("uidHint")}
          </span>
          <ImportNotice phase={phase} onUndo={undo} />
        </div>
        <label className={labelClasses}>
          {t("name")}
          <TextInput id={PLAYER_NAME_FIELD} value={draft.name} onChange={set("name")} maxLength={PLAYER_NAME_MAX} autoComplete="off" />
        </label>
        <label className={labelClasses}>
          {t("server")}
          <Select
            value={draft.server}
            onChange={(event) => {
              setEdit({
                base: player,
                draft: {
                  ...draft,
                  server: event.target.value,
                  starCode: retargetStarCode(draft.starCode, event.target.value),
                },
              });
              setSaved(false);
            }}
          >
            <option value="">{t("serverNone")}</option>
            {SERVERS.map((server) => (
              <option key={server} value={server}>
                {serverName(server)}
              </option>
            ))}
          </Select>
        </label>
        <label className={labelClasses}>
          {t("starCode")}
          <StarCodeInput
            value={draft.starCode}
            server={starCodeShownServer(draft.starCode, draft.server)}
            onCode={(code, server) => {
              setEdit({ base: player, draft: { ...draft, starCode: code, server: server ?? draft.server } });
              setSaved(false);
              if (wrong === "starCode") setWrong(null);
            }}
            aria-invalid={wrong === "starCode"}
            aria-describedby={`${uid}-code-hint`}
          />
          <span
            id={`${uid}-code-hint`}
            role={wrong === "starCode" ? "alert" : undefined}
            className={
              wrong === "starCode" ? "text-fine font-bold text-danger" : "text-fine font-normal text-muted"
            }
          >
            {codeMismatch ? imp("codeServer", {
                  typed: serverName(starCodeServer(draft.starCode) ?? "america"),
                  server: isServer(draft.server) ? serverName(draft.server) : "",
                }) : t("starCodeHint")}
          </span>
        </label>
        <BestFriendsField staged={staged.friends} unsaved={friendsFailed} />
      </div>
      <div className="flex flex-wrap items-center gap-3">
        <Button type="submit" className="min-h-11" disabled={importing || saving}>
          {t("save")}
        </Button>
        <span role="status" className="text-small text-muted">
          {saving ? t("savingFriends") : saved ? t("saved") : ""}
        </span>
      </div>
      {staged.planet !== null && staged.planet !== planet && (
        <p className="text-fine text-muted">{t("planetStaged", { name: staged.planet })}</p>
      )}
      {staged.look && (
        <div className="flex flex-col gap-1 rounded-ctl bg-note p-3">
          <label className="flex min-h-11 cursor-pointer items-center gap-2 text-small font-bold">
            <input
              type="checkbox"
              checked={updateLook}
              onChange={(event) => setUpdateLook(event.target.checked)}
              className="size-4 flex-none accent-[var(--action)]"
            />
            <span>{t("lookUpdate", { count: staged.look.worn })}</span>
          </label>
          <p className="text-fine text-muted">
            {updateLook
              ? staged.look.replaces
                ? t("lookReplaces")
                : t("lookStaged")
              : t("lookKept")}
            {updateLook && photoState.hasPhoto && ` ${t("lookCard")}`}
          </p>
        </div>
      )}
      {lookSaved && !staged.look && (
        <div className="flex flex-col gap-1 rounded-ctl bg-note p-3">
          <p role="status" className="text-small">
            {photoState.hasPhoto && !photoRefreshed ? t("lookSaved") : t("lookSavedPlain")}
          </p>
          <CardPhotoNote state={photoState} onUpdated={() => {
              setRetake(false);
              setPhotoRefreshed(true);
            }} />
        </div>
      )}
      {friendsFailed && staged.friends && (
        <Notice tone="error">
          {t("friendsFailed")}{" "}
          <Button
            type="button"
            variant="quiet"
            size="sm"
            className="min-h-11!"
            disabled={saving}
            onClick={() => void commitFriends(staged.friends ?? [])}
          >
            {t("friendsRetry")}
          </Button>
        </Notice>
      )}
    </form>
  );
}
