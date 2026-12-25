export const KEPT_NOTES = ["accountKept", "playerAdded"] as const;
export type KeptNote = (typeof KEPT_NOTES)[number];

const notesKey = (userId: string) => `mp-notes:${userId}`;

export function isKeptNote(note: unknown): note is KeptNote {
  return (KEPT_NOTES as readonly unknown[]).includes(note);
}

export function readKeptNotes(userId: string): KeptNote[] {
  try {
    const saved: unknown = JSON.parse(window.localStorage.getItem(notesKey(userId)) ?? "null");
    return Array.isArray(saved) ? KEPT_NOTES.filter((note) => saved.includes(note)) : [];
  } catch {
    return [];
  }
}

function write(userId: string, notes: KeptNote[]): void {
  try {
    if (notes.length > 0) window.localStorage.setItem(notesKey(userId), JSON.stringify(notes));
    else window.localStorage.removeItem(notesKey(userId));
  } catch {
    return;
  }
}

export function keepNote(userId: string, note: KeptNote): void {
  write(userId, [...new Set([...readKeptNotes(userId), note])]);
}

export function dropNote(userId: string, note: KeptNote): void {
  write(userId, readKeptNotes(userId).filter((each) => each !== note));
}
