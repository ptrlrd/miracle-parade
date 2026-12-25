import type { LeftBehind } from "./planet-owner";
import type { SyncNotice } from "./planet-session";

export type AccountNotice = SyncNotice | "signedOut" | LeftBehind | "accountChanged";

type Event = Extract<AccountNotice, "refused" | "refusedDay" | "accountKept" | "playerAdded" | LeftBehind>;
type Standing = Extract<AccountNotice, "waiting" | "stopped" | "signedOut">;

export interface SyncNotes {
  standing: Standing | null;
  events: Event[];
}

export const NO_NOTES: SyncNotes = { standing: null, events: [] };

const STANDING: readonly AccountNotice[] = ["waiting", "stopped", "signedOut", null];

const isStanding = (notice: AccountNotice): notice is Standing | null => STANDING.includes(notice);

export function withNotice(notes: SyncNotes, notice: AccountNotice): SyncNotes {
  if (notice === "accountChanged") return NO_NOTES;
  if (isStanding(notice)) return { ...notes, standing: notice };
  const event = notice as Event;
  return notes.events.includes(event) ? notes : { ...notes, events: [...notes.events, event] };
}

export function closeNote(notes: SyncNotes): SyncNotes {
  return notes.events.length > 0 ? { ...notes, events: notes.events.slice(1) } : { ...notes, standing: null };
}

export function shownNote(notes: SyncNotes): Standing | Event | null {
  return notes.events[0] ?? notes.standing;
}
