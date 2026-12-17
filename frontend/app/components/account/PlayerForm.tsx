"use client";

import { StarCodeInput } from "@/app/components/ui/StarCodeInput";
import { useId, useState, type FormEvent } from "react";
import { useTranslations } from "next-intl";
import { Button, IconTile, Select, TextInput } from "@/app/components/ui";
import { SERVERS } from "@/lib/daily-reset";
import { retargetStarCode } from "@/lib/friend-card";
import {
  PLAYER_NAME_MAX,
  checkPlayerDraft,
  type PlayerField,
  type PlayerProfile,
} from "@/lib/player-profile";
import type { PlanetNeighbor } from "./MyPlanetPanel";
import { setPlayer, usePlayer } from "./player-store";

type Draft = Record<keyof PlayerProfile, string>;

export function PlayerForm({ neighbors }: { neighbors: PlanetNeighbor[] }) {
  const t = useTranslations("account.player");
  const serverName = useTranslations("server.names");
  const uid = useId();
  const player = usePlayer();
  const [edit, setEdit] = useState<{ base: PlayerProfile; draft: Draft } | null>(null);
  const [wrong, setWrong] = useState<PlayerField | null>(null);
  const [saved, setSaved] = useState(false);
  const draft: Draft = edit && edit.base === player ? edit.draft : player;
  const labelClasses = "flex min-w-0 flex-col gap-1 text-small font-bold";
  const favorite = neighbors.find((neighbor) => neighbor.id === draft.neighbor);

  const set = (field: keyof PlayerProfile) => (event: { target: { value: string } }) => {
    setEdit({ base: player, draft: { ...draft, [field]: event.target.value } });
    setSaved(false);
    if (wrong === field) setWrong(null);
  };

  const submit = (event: FormEvent) => {
    event.preventDefault();
    const checked = checkPlayerDraft(draft, player.starCode);
    if (!checked.ok) {
      setWrong(checked.field);
      setSaved(false);
      return;
    }
    setPlayer(checked.player);
    setEdit(null);
    setWrong(null);
    setSaved(true);
  };

  return (
    <form
      onSubmit={submit}
      noValidate
      aria-labelledby={`${uid}-title`}
      className="flex w-full max-w-[44rem] flex-col gap-3"
    >
      <div>
        <h2 id={`${uid}-title`}>{t("title")}</h2>
        <p className="mt-1 max-w-measure text-small text-muted">{t("lead")}</p>
      </div>
      <div className="grid gap-3 sm:grid-cols-2">
        <label className={labelClasses}>
          {t("name")}
          <TextInput value={draft.name} onChange={set("name")} maxLength={PLAYER_NAME_MAX} autoComplete="off" />
        </label>
        <label className={labelClasses}>
          {t("uid")}
          <TextInput
            value={draft.uid}
            onChange={set("uid")}
            inputMode="numeric"
            pattern="[0-9]*"
            maxLength={12}
            autoComplete="off"
            spellCheck={false}
            aria-invalid={wrong === "uid"}
            aria-describedby={`${uid}-uid-hint`}
          />
          <span
            id={`${uid}-uid-hint`}
            role={wrong === "uid" ? "alert" : undefined}
            className={wrong === "uid" ? "text-fine font-bold text-danger" : "text-fine font-normal text-muted"}
          >
            {t("uidHint")}
          </span>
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
            server={draft.server}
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
            {t("starCodeHint")}
          </span>
        </label>
        {neighbors.length > 0 && (
          <label className={labelClasses}>
            {t("neighbor")}
            <span className="flex min-w-0 items-center gap-2">
              <Select value={favorite ? draft.neighbor : ""} onChange={set("neighbor")} className="flex-1">
                <option value="">{t("neighborNone")}</option>
                {neighbors.map((neighbor) => (
                  <option key={neighbor.id} value={neighbor.id}>
                    {neighbor.name}
                  </option>
                ))}
              </Select>
              {favorite && <IconTile entity={favorite.art} size="sm" className="flex-none" />}
            </span>
          </label>
        )}
      </div>
      <div className="flex flex-wrap items-center gap-3">
        <Button type="submit" className="min-h-11">
          {t("save")}
        </Button>
        <span role="status" className="text-small text-muted">
          {saved ? t("saved") : ""}
        </span>
      </div>
    </form>
  );
}
