"use client";

import { useId, useState, type FormEvent } from "react";
import { useTranslations } from "next-intl";
import { readPlanetName } from "@/app/components/planet/my-planet";
import { readPlayer } from "@/app/components/account/player-store";
import { PieceSearch, ScanPieces } from "@/app/components/blueprints/BlueprintForm";
import { usePieceIndex } from "@/app/components/blueprints/BlueprintParts";
import { useApiError } from "@/app/components/blueprints/SocialParts";
import { setProfile } from "@/app/components/blueprints/social-store";
import { readCharacter, setCharacter, useCharacter } from "@/app/components/character/character-store";
import { useCharacterManifest } from "@/app/components/character/manifest-store";
import { Notice } from "@/app/components/contribute/shared";
import { ChipPicker, PieceList, languageOptions } from "@/app/components/profile/ProfileParts";
import { Button, Select, TextInput, inputClasses } from "@/app/components/ui";
import { BIO_MAX, NAME_MAX, isHandle, type CreatorProfile } from "@/lib/blueprints";
import { cn } from "@/lib/cn";
import { editorApi } from "@/lib/editor-api";
import { FRIEND_GALAXIES, FRIEND_SERVERS, textError, tidyText, type FriendCardError } from "@/lib/friend-card";
import { dressInPieces } from "@/lib/outfit-post";
import {
  GREETING_MAX,
  HOME_LEVELS,
  LANGUAGES_MAX,
  LOOKING_FOR,
  LOOKING_MAX,
  NEIGHBORS_MAX,
  PLANET_NAME_MAX,
  PLAY_TIMES,
  profileSeed,
  PROFILE_LANGUAGES,
  WEARING_MAX,
  savedCharacterPieces,
  withPiece,
} from "@/lib/profile-details";

const NEIGHBOR_KINDS = ["neighbor"] as const;
const CLOTHING_KINDS = ["clothing"] as const;

type Notice = { tone: "done" | "error"; text: string } | null;

function WearingEditor({ profile }: { profile: CreatorProfile | null }) {
  const t = useTranslations("profile");
  const fb = useTranslations("friendBoard");
  const errorText = useApiError();
  const pieceIndex = usePieceIndex();
  const manifestState = useCharacterManifest(true);
  const manifest = manifestState.status === "ready" ? manifestState.manifest : null;
  const character = useCharacter();
  const [list, setList] = useState<string[]>(() => profile?.wearing ?? []);
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState<Notice>(null);
  const saved = profile?.wearing ?? [];
  const changed = list.length !== saved.length || list.some((ref, at) => ref !== saved[at]);
  const canUseCharacter = Boolean(manifest && pieceIndex && character);

  function useSavedCharacter() {
    if (!manifest || !pieceIndex || !character) return;
    const refs = savedCharacterPieces(
      character.pieces,
      manifest.slots,
      (id) => manifest.pieces[String(id)]?.ref ?? `clothing.${id}`,
      (ref) => pieceIndex.has(ref),
    );
    if (refs.length === 0) {
      setNotice({ tone: "error", text: t("characterEmpty") });
      return;
    }
    setList(refs);
    setNotice(null);
  }

  async function save() {
    setBusy(true);
    setNotice(null);
    try {
      const result = (await editorApi.saveWearing(list)).profile;
      setProfile(result);
      let dressed = false;
      if (manifest && list.length > 0) {
        setCharacter(dressInPieces(manifest, readCharacter(), list).look);
        dressed = true;
      }
      setNotice({ tone: "done", text: dressed ? t("wearingSavedCharacter") : t("wearingSaved") });
    } catch (failure) {
      setNotice({ tone: "error", text: errorText(failure) });
    } finally {
      setBusy(false);
    }
  }

  return (
    <section aria-labelledby="profile-wearing" className="flex flex-col gap-3 rounded-ctl bg-note p-3">
      <h3 id="profile-wearing" className="text-lead">
        {t("wearing")}
      </h3>
      <p className="max-w-measure text-fine text-muted">{t("wearingLead")}</p>
      {!profile && <p className="text-small font-bold">{t("wearingNeedsProfile")}</p>}
      {profile && (
        <>
          <p className="text-small font-bold tabular-nums">{t("wearingCount", { count: list.length, max: WEARING_MAX })}</p>
          {list.length > 0 ? (
            <PieceList refs={list} index={pieceIndex} onRemove={(ref) => setList(list.filter((each) => each !== ref))} />
          ) : (
            <p className="text-small text-muted">{t("wearingEmpty")}</p>
          )}
          {list.length < WEARING_MAX && (
            <PieceSearch
              kinds={CLOTHING_KINDS}
              label={t("addClothing")}
              invalid={false}
              onAdd={(ref) => setList(withPiece(list, ref, WEARING_MAX))}
            />
          )}
          <ScanPieces
            kind="outfit"
            hint={t("scanReplaces")}
            pieceIndex={pieceIndex}
            onPicture={null}
            addLabel={(count) => t("scanUse", { count })}
            onAdd={(found) => {
              setList([...new Set(found.map((piece) => piece.ref))].slice(0, WEARING_MAX));
              setNotice(null);
            }}
          />
          <div className="flex flex-wrap items-center gap-2">
            <Button type="button" variant="secondary" size="sm" className="min-h-11" disabled={!canUseCharacter} onClick={useSavedCharacter}>
              {t("useCharacter")}
            </Button>
            {!character && <span className="text-fine text-muted">{t("noCharacter")}</span>}
          </div>
          {notice && <Notice tone={notice.tone}>{notice.text}</Notice>}
          <Button type="button" className="min-h-11 self-start" disabled={busy || !changed} onClick={save}>
            {busy ? fb("saving") : t("saveWearing")}
          </Button>
        </>
      )}
    </section>
  );
}

export function ProfileEditor({ profile }: { profile: CreatorProfile | null }) {
  const t = useTranslations("profile");
  const ts = useTranslations("blueprintSocial");
  const fb = useTranslations("friendBoard");
  const serverName = useTranslations("server.names");
  const galaxyName = useTranslations("galaxy");
  const errorText = useApiError();
  const pieceIndex = usePieceIndex();
  const uid = useId();
  const [seed] = useState(() =>
    profile ? null : profileSeed(readPlayer(), readPlanetName(), NAME_MAX),
  );
  const [name, setName] = useState(profile?.name ?? seed?.name ?? "");
  const [handle, setHandle] = useState(profile?.handle ?? "");
  const [greeting, setGreeting] = useState(profile?.greeting ?? "");
  const [bio, setBio] = useState(profile?.bio ?? "");
  const [server, setServer] = useState<string>(() => profile?.server ?? seed?.server ?? "");
  const [galaxy, setGalaxy] = useState<string>(profile?.galaxy ?? "");
  const [planetName, setPlanetName] = useState(profile?.planetName ?? seed?.planetName ?? "");
  const [homeLevel, setHomeLevel] = useState(profile?.homeLevel ? String(profile.homeLevel) : "");
  const [languages, setLanguages] = useState<string[]>(profile?.languages ?? []);
  const [lookingFor, setLookingFor] = useState<string[]>(profile?.lookingFor ?? []);
  const [playTime, setPlayTime] = useState(profile?.playTime ?? "");
  const [adult, setAdult] = useState(profile?.adult ?? false);
  const [neighbors, setNeighbors] = useState<string[]>(profile?.neighbors ?? seed?.neighbors ?? []);
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState<Notice>(null);
  const label = "flex min-w-0 flex-col gap-1 text-small font-bold";
  const hint = "text-fine font-normal text-muted";

  function textProblem(value: string, max: number, tooLong: string): string | null {
    const found: FriendCardError | null = textError(tidyText(value), max, "noteLong");
    if (!found) return null;
    return found === "noteLong" ? tooLong : fb(`errors.${found}`);
  }

  async function submit(event: FormEvent) {
    event.preventDefault();
    const cleanHandle = handle.trim().toLowerCase();
    const problem =
      (!isHandle(cleanHandle) && ts("handleRule")) ||
      (!name.trim() && ts("nameNeeded")) ||
      textProblem(greeting, GREETING_MAX, t("greetingLong", { max: GREETING_MAX })) ||
      textProblem(planetName, PLANET_NAME_MAX, t("planetLong", { max: PLANET_NAME_MAX })) ||
      null;
    if (problem) {
      setNotice({ tone: "error", text: problem });
      return;
    }
    setBusy(true);
    setNotice(null);
    try {
      const saved = (
        await editorApi.saveCreatorProfile({
          handle: cleanHandle,
          name,
          bio,
          greeting: tidyText(greeting),
          server: server as CreatorProfile["server"],
          galaxy: galaxy as CreatorProfile["galaxy"],
          planetName: tidyText(planetName),
          homeLevel: homeLevel ? Number(homeLevel) : null,
          languages,
          lookingFor,
          playTime,
          adult,
          neighbors,
        })
      ).profile;
      setProfile(saved);
      setHandle(saved.handle);
      setNotice({ tone: "done", text: t("saved") });
    } catch (failure) {
      setNotice({ tone: "error", text: errorText(failure) });
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="flex flex-col gap-4">
      <form onSubmit={submit} noValidate className="flex flex-col gap-4">
        <div className="grid gap-3 sm:grid-cols-2">
          <label className={label}>
            {t("displayName")}
            <TextInput value={name} onChange={(event) => setName(event.target.value)} maxLength={NAME_MAX * 2} autoComplete="nickname" />
          </label>
          <label className={label}>
            {ts("handle")}
            <span className={hint}>{ts("handleHint")}</span>
            <TextInput
              value={handle}
              onChange={(event) => setHandle(event.target.value.toLowerCase())}
              maxLength={20}
              autoComplete="off"
              spellCheck={false}
            />
          </label>
          <label className={cn(label, "sm:col-span-2")}>
            {t("greeting")}
            <span className={hint}>{t("greetingHint", { max: GREETING_MAX })}</span>
            <TextInput value={greeting} onChange={(event) => setGreeting(event.target.value)} maxLength={GREETING_MAX * 2} autoComplete="off" />
          </label>
          <label className={cn(label, "sm:col-span-2")}>
            {ts("bio")}
            <textarea
              value={bio}
              onChange={(event) => setBio(event.target.value)}
              maxLength={BIO_MAX * 2}
              rows={2}
              className={cn(inputClasses(), "min-h-20 py-2")}
            />
          </label>
          <label className={label}>
            {fb("server")}
            <Select value={server} onChange={(event) => setServer(event.target.value)}>
              <option value="">{t("notSet")}</option>
              {FRIEND_SERVERS.map((each) => (
                <option key={each} value={each}>
                  {serverName(each)}
                </option>
              ))}
            </Select>
          </label>
          <label className={label}>
            {fb("galaxy")}
            <Select value={galaxy} onChange={(event) => setGalaxy(event.target.value)}>
              <option value="">{t("notSet")}</option>
              {FRIEND_GALAXIES.map((each) => (
                <option key={each} value={each}>
                  {galaxyName(each)}
                </option>
              ))}
            </Select>
          </label>
          <label className={label}>
            {t("planetName")}
            <TextInput value={planetName} onChange={(event) => setPlanetName(event.target.value)} maxLength={PLANET_NAME_MAX * 2} autoComplete="off" />
          </label>
          <label className={label}>
            {t("homeLevel")}
            <Select value={homeLevel} onChange={(event) => setHomeLevel(event.target.value)}>
              <option value="">{t("notSet")}</option>
              {HOME_LEVELS.map((level) => (
                <option key={level} value={level}>
                  {t("homeLevelOption", { level })}
                </option>
              ))}
            </Select>
          </label>
        </div>

        <ChipPicker
          legend={t("languages")}
          hint={t("pickUpTo", { max: LANGUAGES_MAX })}
          options={languageOptions(PROFILE_LANGUAGES)}
          selected={languages}
          max={LANGUAGES_MAX}
          onChange={setLanguages}
        />
        <ChipPicker
          legend={t("lookingFor")}
          hint={t("pickUpTo", { max: LOOKING_MAX })}
          options={LOOKING_FOR.map((tag) => ({ value: tag, label: t(`looking.${tag}`) }))}
          selected={lookingFor}
          max={LOOKING_MAX}
          onChange={setLookingFor}
        />
        <label className={cn(label, "sm:max-w-xs")}>
          {t("playTime")}
          <Select value={playTime} onChange={(event) => setPlayTime(event.target.value)}>
            <option value="">{t("notSet")}</option>
            {PLAY_TIMES.map((time) => (
              <option key={time} value={time}>
                {t(`times.${time}`)}
              </option>
            ))}
          </Select>
        </label>
        <label className="flex min-h-11 items-start gap-2.5 rounded-ctl bg-note px-3 py-2.5 text-small">
          <input
            type="checkbox"
            checked={adult}
            onChange={(event) => setAdult(event.target.checked)}
            className="mt-0.5 size-4 flex-none accent-[var(--action)]"
          />
          <span className="flex min-w-0 flex-col">
            <span className="font-bold">{t("adult")}</span>
            <span className={hint}>{t("adultHint")}</span>
          </span>
        </label>

        <div className="flex min-w-0 flex-col gap-2" role="group" aria-labelledby={`${uid}-neighbors`}>
          <span id={`${uid}-neighbors`} className="text-small font-bold">
            {t("neighbors")}
          </span>
          <span className={hint}>{t("neighborsHint", { max: NEIGHBORS_MAX })}</span>
          {neighbors.length > 0 && (
            <PieceList refs={neighbors} index={pieceIndex} onRemove={(ref) => setNeighbors(neighbors.filter((each) => each !== ref))} />
          )}
          {neighbors.length < NEIGHBORS_MAX && (
            <PieceSearch
              kinds={NEIGHBOR_KINDS}
              label={t("findNeighbor")}
              invalid={false}
              onAdd={(ref) => setNeighbors(withPiece(neighbors, ref, NEIGHBORS_MAX))}
            />
          )}
        </div>

        <p className={hint}>{t("public")}</p>
        {notice && <Notice tone={notice.tone}>{notice.text}</Notice>}
        <Button type="submit" className="min-h-11 self-start" disabled={busy}>
          {busy ? fb("saving") : profile ? ts("saveProfile") : ts("createProfile")}
        </Button>
      </form>
      <WearingEditor profile={profile} />
    </div>
  );
}

