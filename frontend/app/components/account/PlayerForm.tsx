"use client";

import { StarCodeInput } from "@/app/components/ui/StarCodeInput";
import { useEffect, useId, useRef, useState, type FormEvent } from "react";
import { Notice } from "@/app/components/contribute/shared";
import { PLANET_NAME_MAX, setPlanetName, usePlanetName } from "@/app/components/planet/my-planet";
import { setProfile, useSocial } from "@/app/components/blueprints/social-store";
import { editorApi } from "@/lib/editor-api";
import { UNKNOWN, accountImportPlan, known, type Known } from "@/lib/import-snapshot";
import type { Locale } from "@/i18n/locales";
import { readMarketToken, rememberMarketToken } from "@/app/components/tools/market-store";
import {
  PassportPrices,
  listPassportPrices,
  loadCropCatalog,
  useCropCatalog,
  useOwnListing,
} from "@/app/components/passport/PassportPrices";
import {
  NO_PRICES,
  PASSPORT_PRICES_EVENT,
  checkPriceRows,
  marketNote,
  planListing,
  passportPreview,
  pricesFromPreview,
  pricesServer,
  pricesToRestore,
  rowsFromCrops,
  storedPrices,
  type PricesDraft,
  type StoredPrices,
} from "@/lib/passport-prices";
import { readCharacter, setCharacter } from "@/app/components/character/character-store";
import { settledManifest } from "@/app/components/character/manifest-store";
import type { Look } from "@/lib/character";
import { useLocale, useTranslations } from "next-intl";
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
import { ActivityPicker } from "@/app/components/passport/ActivityPicker";
import { BestFriendsField } from "./BestFriendsField";
import { setPlayer, usePlayer } from "./player-store";

export const PLAYER_NAME_FIELD = "player-name-field";

type Draft = Record<keyof PlayerProfile, string>;
type SaveValues = {
  draft: Draft;
  staged: Staged;
  prices: PricesDraft;
  updateLook: boolean;
  list: boolean;
  mismatch: boolean;
};
type SaveOutcome = "refused" | "partial" | "saved";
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
  const pp = useTranslations("passportPrices");
  const hobbies = useTranslations("passportHobbies");
  const locale = useLocale() as Locale;
  const serverName = useTranslations("server.names");
  const uid = useId();
  const player = usePlayer();
  const importAvailable = useImportAvailable();
  const social = useSocial();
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
  const [prices, setPrices] = useState<PricesDraft>(NO_PRICES);
  const [alsoList, setAlsoList] = useState(false);
  const [listedDone, setListedDone] = useState(false);
  const [badPrice, setBadPrice] = useState<string | null>(null);
  const [pricesProblem, setPricesProblem] = useState("");
  const [listingVersion, setListingVersion] = useState(0);
  const [pricesSaving, setPricesSaving] = useState(false);
  const submitting = useRef(false);
  const [picks, setPicks] = useState<{ ids: string[]; dirty: boolean }>({ ids: [], dirty: false });
  const cropCatalog = useCropCatalog(prices.rows.length > 0);
  const ownListing = useOwnListing("", prices.rows.length > 0, listingVersion);
  useEffect(() => {
    let live = true;
    editorApi
      .passportState()
      .then((state) => {
        if (!live) return;
        setPrices((now) => (now.dirty ? now : { rows: rowsFromCrops(state.prices.crops), dirty: false }));
        setPicks((now) => (now.dirty ? now : { ids: state.activities, dirty: false }));
      })
      .catch(() => undefined);
    return () => {
      live = false;
    };
  }, []);
  const draft: Draft = edit && edit.base === player ? edit.draft : player;
  const codeMismatch = importedServer !== null && starCodeConflict(draft.starCode, draft.server) !== null;
  const { phase, run, undo } = useImportRunner({
    onImport: async (preview) => {
      const before = { edit, staged, prices, alsoList };
      const friendsBefore: Known<string[]> =
        social.status === "ready" ? known(social.me.profile?.neighbors ?? []) : UNKNOWN;
      const pricesBefore: Known<StoredPrices> = await editorApi
        .passportState()
        .then((state) => known(storedPrices(state.prices)))
        .catch(() => UNKNOWN);
      const catalog = await loadCropCatalog(locale);
      const found = pricesFromPreview(preview, catalog);
      if (found.rows.length > 0) {
        setPrices({ rows: found.rows, dirty: true });
        setAlsoList(false);
        setBadPrice(null);
        setListedDone(false);
        setPricesProblem("");
      }
      const friends = friendsFromPreview(preview);
      const hasPieces = preview.look.pieces.length + preview.dropped.pieces > 0;
      const studio = hasPieces ? await settledManifest() : null;
      const unread = hasPieces && studio?.status !== "ready";
      const look =
        studio?.status === "ready"
          ? savedLookFromPreview(studio.manifest, preview, readCharacter())
          : null;
      const imported = playerFromPreview(draft, preview);
      const nextPrices: PricesDraft = found.rows.length > 0 ? { rows: found.rows, dirty: true } : prices;
      const nextStaged: Staged = {
        planet: preview.planet ? planetFromPreview(preview, planet, PLANET_NAME_MAX) : null,
        friends: friends.length > 0 ? friends : null,
        look: look ? { look: look.look, worn: look.worn, replaces: look.replaced } : null,
      };
      const mismatch = starCodeConflict(imported.starCode, imported.server) !== null;
      setEdit({ base: player, draft: imported });
      setImportedServer(mismatch ? imported.server : null);
      setStaged(nextStaged);
      setUpdateLook(true);
      setLookSaved(false);
      setWrong(null);
      setSaved(false);
      setFriendsFailed(false);
      const plan = accountImportPlan({
        friends: friendsBefore,
        prices: pricesBefore,
        importsFriends: nextStaged.friends !== null,
        importsPrices: found.rows.length > 0,
      });
      const stored = {
        player,
        planet,
        friends: friendsBefore.known ? friendsBefore.value : [],
        prices: pricesBefore.known ? pricesBefore.value : null,
      };
      const outcome = await save({
        draft: imported,
        staged: {
          ...nextStaged,
          friends: plan.commitFriends ? nextStaged.friends : null,
          look: null,
        },
        prices: plan.keepPricesStaged ? { ...nextPrices, dirty: false } : nextPrices,
        updateLook: false,
        list: false,
        mismatch,
      });
      const savedAll = outcome === "saved";
      if (savedAll) {
        setStaged({
          ...NOTHING_STAGED,
          look: nextStaged.look,
          friends: plan.keepFriendsStaged ? nextStaged.friends : null,
        });
      } else if (plan.keepFriendsStaged) {
        setStaged((now) => ({ ...now, friends: nextStaged.friends }));
      }
      if (plan.keepFriendsStaged) setFriendsFailed(true);
      if (plan.keepPricesStaged) setPricesProblem(pp("saveFailed"));
      const uses: ImportField[] = ["name", "server", "planet", "neighbors", "prices"];
      const lookLeft = unread
        ? 0
        : look
          ? look.left
          : preview.look.pieces.length + preview.dropped.pieces;
      if (look) uses.push("look");
      return importOutcome(passportPreview(preview, found.rows), uses, {
        left: preview.dropped.neighbors + lookLeft + found.left,
        leftBy: { neighbors: preview.dropped.neighbors, pieces: lookLeft, crops: found.left },
        market: marketNote(preview),
        overlap: look?.overlap,
        lookUnread: unread,
        card: savedAll ? "updated" : "failed",
        undo: () => {
          setImportedServer(null);
          setEdit(before.edit);
          setStaged(before.staged);
          setPrices(before.prices);
          setAlsoList(before.alsoList);
          setSaved(false);
          setPricesProblem("");
          setFriendsFailed(false);
          if (outcome !== "refused") void restoreStored(stored, plan.commitFriends, plan.commitPrices);
        },
      });
    },
    stamp: JSON.stringify([draft, staged, prices]),
    onBusy: setImporting,
  });
  const restoreStored = async (
    stored: { player: PlayerProfile; planet: string; friends: string[]; prices: StoredPrices | null },
    friendsChanged: boolean,
    pricesChanged: boolean,
  ) => {
    setPlayer(stored.player);
    setPlanetName(stored.planet);
    if (friendsChanged && !(await saveFriends(stored.friends))) {
      setStaged((now) => ({ ...now, friends: stored.friends }));
      setFriendsFailed(true);
    }
    if (pricesChanged && stored.prices) await restorePrices(stored.prices);
  };

  const restorePrices = async (before: StoredPrices) => {
    setPricesSaving(true);
    try {
      const now = await editorApi.passportState();
      const back = pricesToRestore(before, now.prices);
      const state = back ? await editorApi.setPassportPrices(back.server, back.crops) : now;
      setPrices((draft) => (draft.dirty ? draft : { rows: rowsFromCrops(state.prices.crops), dirty: false }));
      window.dispatchEvent(new Event(PASSPORT_PRICES_EVENT));
    } catch {
      setPrices((draft) => (draft.dirty ? draft : { rows: rowsFromCrops(before.crops), dirty: true }));
      setPricesProblem(pp("restoreFailed"));
    }
    setPricesSaving(false);
  };

  const labelClasses = "flex min-w-0 flex-col gap-1 text-small font-bold";

  const set = (field: keyof PlayerProfile) => (event: { target: { value: string } }) => {
    setEdit({ base: player, draft: { ...draft, [field]: event.target.value } });
    setSaved(false);
    if (wrong === field) setWrong(null);
  };

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    if (importing || saving || pricesSaving || submitting.current) return;
    submitting.current = true;
    try {
      await save();
    } finally {
      submitting.current = false;
    }
  };

  const currentValues = (): SaveValues => ({
    draft,
    staged,
    prices,
    updateLook,
    list: alsoList,
    mismatch: codeMismatch,
  });

  const save = async (values: SaveValues = currentValues()): Promise<SaveOutcome> => {
    const checked = checkPlayerDraft(values.draft, player.starCode);
    if (values.mismatch) {
      setWrong("starCode");
      setSaved(false);
      return "refused";
    }
    if (!checked.ok) {
      setWrong(checked.field);
      setSaved(false);
      return "refused";
    }
    const priced = checkPriceRows(values.prices.rows, values.prices.dirty ? await loadCropCatalog(locale) : cropCatalog);
    const server = pricesServer(checked.player.server);
    if (values.prices.dirty && values.prices.rows.length > 0 && !server) {
      setPricesProblem(pp("needServer"));
      setSaved(false);
      return "refused";
    }
    if (values.prices.dirty && !priced.ok) {
      setBadPrice(priced.id);
      setSaved(false);
      return "refused";
    }
    setBadPrice(null);
    setPricesProblem("");
    setListedDone(false);
    setPlayer(checked.player);
    if (values.staged.planet !== null) setPlanetName(values.staged.planet);
    if (values.staged.look && values.updateLook) setCharacter(values.staged.look.look);
    setLookSaved(Boolean(values.staged.look && values.updateLook));
    setPhotoRefreshed(false);
    const friends = values.staged.friends;
    setEdit(null);
    setStaged(friends ? { ...NOTHING_STAGED, friends } : NOTHING_STAGED);
    setWrong(null);
    setFriendsFailed(false);
    setSaved(true);
    let ok = true;
    if (friends) ok = (await commitFriends(friends)) && ok;
    if (values.prices.dirty && priced.ok) ok = (await commitPrices(priced.crops, checked.player.server)) && ok;
    if (priced.ok) await commitListing(priced.crops, server, checked.player, values.list);
    if (picks.dirty) ok = (await commitPicks(picks.ids)) && ok;
    return ok ? "saved" : "partial";
  };

  const commitPicks = async (ids: string[]): Promise<boolean> => {
    setPricesSaving(true);
    let ok = true;
    try {
      const state = await editorApi.setPassportActivities(ids);
      setPicks({ ids: state.activities, dirty: false });
      window.dispatchEvent(new Event(PASSPORT_PRICES_EVENT));
    } catch {
      setPricesProblem(hobbies("saveFailed"));
      ok = false;
    }
    setPricesSaving(false);
    return ok;
  };

  const commitPrices = async (crops: { id: string; price: number }[], from: string = draft.server): Promise<boolean> => {
    setPricesSaving(true);
    let ok = true;
    try {
      const state = await editorApi.setPassportPrices(pricesServer(from) ?? "america", crops);
      setPrices({ rows: rowsFromCrops(state.prices.crops), dirty: false });
      window.dispatchEvent(new Event(PASSPORT_PRICES_EVENT));
    } catch {
      setPricesProblem(pp("saveFailed"));
      ok = false;
    }
    setPricesSaving(false);
    return ok;
  };

  const commitListing = async (
    crops: { id: string; price: number }[],
    server: ReturnType<typeof pricesServer>,
    saved: PlayerProfile,
    list: boolean,
  ) => {
    const plan = planListing(list, crops, server, saved.starCode, saved.name);
    if (plan.kind === "none") return;
    if (plan.kind === "blocked") {
      setPricesProblem(pp("listBlocked"));
      return;
    }
    setPricesSaving(true);
    const listed = await listPassportPrices({
      own: ownListing,
      identity: { starCode: plan.starCode, server: plan.server, name: plan.name },
      crops: plan.crops,
      token: readMarketToken(),
    });
    if (listed.ok) {
      if (listed.token) rememberMarketToken(listed.token);
      setListedDone(true);
      setAlsoList(false);
      setListingVersion((now) => now + 1);
    } else {
      setPricesProblem(`${pp("listFailed")} ${listed.message}`.trim());
    }
    setPricesSaving(false);
  };

  const commitFriends = async (friends: string[]): Promise<boolean> => {
    setSaving(true);
    const ok = await saveFriends(friends);
    setSaving(false);
    setFriendsFailed(!ok);
    if (ok) setStaged((now) => (now.friends === friends ? { ...now, friends: null } : now));
    return ok;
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
        <ActivityPicker
          value={picks.ids}
          onChange={(next) => {
            setPicks({ ids: next, dirty: true });
            setSaved(false);
          }}
        />
        <PassportPrices
          draft={prices}
          crops={cropCatalog}
          badId={badPrice}
          existing={ownListing !== null}
          listed={alsoList}
          onListed={setAlsoList}
          canList={draft.starCode.trim() !== "" && pricesServer(draft.server) !== null}
          onChange={(next) => {
            setPrices(next);
            setBadPrice(null);
            setSaved(false);
          }}
        />
      </div>
      <div className="flex flex-wrap items-center gap-3">
        <Button type="submit" className="min-h-11" disabled={importing || saving || pricesSaving}>
          {t("save")}
        </Button>
        <span role="status" className="text-small text-muted">
          {pricesSaving ? pp("saving") : saving ? t("savingFriends") : saved ? `${t("saved")}${listedDone ? ` ${pp("listed")}` : ""}` : ""}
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
      {pricesProblem && <Notice tone="error">{pricesProblem}</Notice>}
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
