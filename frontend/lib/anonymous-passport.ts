import type { Look } from "@/lib/character";
import type { AnonymousPassportBody, AnonymousPassportState } from "@/lib/editor-api";
import { DEFAULT_BACKGROUND } from "@/lib/passport-backgrounds";
import { RECIPE_VERSION, type PhotoRecipe } from "@/lib/passport-recipe";
import { PLAYER_NAME_MAX, checkPlayerDraft, type PlayerField } from "@/lib/player-profile";
import { PLANET_NAME_LIMIT, friendsFromPreview, planetFromPreview, playerFromPreview } from "@/lib/uid-import";
import type { ImportField, UidPreview } from "@/lib/uid-import";
import { cardThemeId, type CardThemeId } from "@/lib/share-card/card-themes";
import { tidyText } from "@/lib/friend-card";
import { pickableRefs } from "@/lib/neighbor-picture";
import type { IndexEntry } from "@/lib/search-index";
import { NEIGHBORS_MAX } from "@/lib/profile-details";

export const PASSPORT_KEEP_DAYS = 30;

export const PASSPORT_IMPORT_FIELDS: readonly ImportField[] = ["name", "server", "neighbors"];

const DEGREE = Math.PI / 180;

export const DEFAULT_PORTRAIT_RECIPE: PhotoRecipe = {
  v: RECIPE_VERSION,
  bg: DEFAULT_BACKGROUND,
  pose: null,
  at: 0,
  view: { turn: 0.41888, tilt: 82 * DEGREE, zoom: 1, x: 0, y: 0, z: 0 },
};

export interface PassportDraft {
  name: string;
  planetName: string;
  uid: string;
  server: string;
  starCode: string;
  neighbor: string;
  friends: string[];
  showUid: boolean;
  shape: "wide" | "tall";
  theme: CardThemeId;
  activities: string[];
}

export const EMPTY_DRAFT: PassportDraft = {
  name: "",
  planetName: "",
  uid: "",
  server: "",
  starCode: "",
  neighbor: "",
  friends: [],
  showUid: false,
  shape: "wide",
  theme: "classic",
  activities: [],
};

export type DraftCheck =
  | { ok: true; body: AnonymousPassportBody }
  | { ok: false; field: PlayerField | "name" };

export function draftFromState(state: AnonymousPassportState): PassportDraft {
  return {
    name: state.player.name,
    planetName: state.planetName,
    uid: state.player.uid,
    server: state.player.server,
    starCode: state.player.starCode,
    neighbor: state.player.neighbor,
    friends: state.friends,
    showUid: state.showUid,
    shape: state.shape,
    theme: cardThemeId(state.theme),
    activities: state.activities,
  };
}

export function draftChanged(state: AnonymousPassportState, draft: PassportDraft): boolean {
  const saved = draftFromState(state);
  return (
    saved.name !== draft.name ||
    saved.planetName !== draft.planetName ||
    saved.uid !== draft.uid ||
    saved.server !== draft.server ||
    saved.starCode !== draft.starCode ||
    saved.neighbor !== draft.neighbor ||
    saved.friends.join() !== draft.friends.join() ||
    saved.activities.join() !== draft.activities.join()
  );
}

export function checkDraft(draft: PassportDraft, stored?: string | null): DraftCheck {
  if (!tidyText(draft.name)) return { ok: false, field: "name" };
  const checked = checkPlayerDraft(
    {
      name: draft.name,
      uid: draft.uid,
      server: draft.server,
      starCode: draft.starCode,
      neighbor: draft.neighbor,
    },
    stored,
  );
  if (!checked.ok) return checked;
  return {
    ok: true,
    body: {
      player: checked.player,
      planetName: tidyText(draft.planetName).slice(0, PLANET_NAME_LIMIT),
      friends: draft.friends.slice(0, NEIGHBORS_MAX),
      showUid: draft.showUid && checked.player.uid !== "",
      shape: draft.shape,
      theme: draft.theme,
      activities: draft.activities,
    },
  };
}

export function bodyFromState(
  state: AnonymousPassportState,
  changes: Partial<Pick<AnonymousPassportBody, "showUid" | "shape" | "theme">>,
): AnonymousPassportBody {
  return {
    player: state.player,
    planetName: state.planetName,
    friends: state.friends,
    showUid: state.showUid,
    shape: state.shape,
    theme: cardThemeId(state.theme),
    activities: state.activities,
    ...changes,
  };
}

export function withoutPictureless(
  body: AnonymousPassportBody,
  index: ReadonlyMap<string, IndexEntry> | null,
): AnonymousPassportBody {
  const [favorite = ""] = pickableRefs(body.player.neighbor ? [body.player.neighbor] : [], index);
  return {
    ...body,
    player: { ...body.player, neighbor: favorite },
    friends: pickableRefs(body.friends, index),
  };
}

export function withLook(body: AnonymousPassportBody, look: Look | null): AnonymousPassportBody {
  return look ? { ...body, look } : body;
}

export function draftFromPreview(draft: PassportDraft, preview: UidPreview): PassportDraft {
  const player = playerFromPreview(
    {
      name: draft.name,
      uid: draft.uid,
      server: draft.server,
      starCode: draft.starCode,
      neighbor: draft.neighbor,
    },
    preview,
  );
  const friends = friendsFromPreview(preview);
  return {
    ...draft,
    name: player.name.slice(0, PLAYER_NAME_MAX),
    uid: player.uid,
    server: player.server,
    starCode: player.starCode,
    neighbor: player.neighbor,
    planetName: planetFromPreview(preview, draft.planetName, PLANET_NAME_LIMIT),
    friends: friends.length > 0 ? friends : draft.friends,
  };
}

export function draftBeforeImport(typed: PassportDraft, savedUid: string | undefined): PassportDraft {
  return { ...typed, uid: savedUid ?? "" };
}

export function daysLeft(expiresAt: string, now: number): number {
  const left = Date.parse(expiresAt) - now;
  return Number.isFinite(left) ? Math.max(0, Math.ceil(left / 86_400_000)) : 0;
}
