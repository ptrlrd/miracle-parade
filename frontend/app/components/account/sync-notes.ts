import type { SyncNotice } from "./planet-session";

export type AccountNotice = SyncNotice | "signedOut" | "profileLost" | "accountChanged";

type Standing = "waiting" | "stopped" | "signedOut";
type Event = "refused" | "profileLost";

export interface SyncNotes {
  standing: Standing | null;
  event: Event | null;
}

export const NO_NOTES: SyncNotes = { standing: null, event: null };

export function withNotice(notes: SyncNotes, notice: AccountNotice): SyncNotes {
  if (notice === "accountChanged") return NO_NOTES;
  if (notice === "refused" || notice === "profileLost") return { ...notes, event: notice };
  return { ...notes, standing: notice };
}

export function closeNote(notes: SyncNotes): SyncNotes {
  return notes.event ? { ...notes, event: null } : { ...notes, standing: null };
}

export function shownNote(notes: SyncNotes): Standing | Event | null {
  return notes.event ?? notes.standing;
}
