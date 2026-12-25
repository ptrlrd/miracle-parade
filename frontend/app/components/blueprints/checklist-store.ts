import { useSyncExternalStore } from "react";
import {
  CHECKLISTS_MAX,
  EMPTY_DRAFT,
  cleanCode,
  cleanTitle,
  parseChecklists,
  parseDraft,
  type Checklist,
  type ChecklistDraft,
  type Checklists,
} from "@/lib/checklists";

export const CHECKLISTS_KEY = "mp-checklists";
export const CHECKLIST_DRAFT_KEY = "mp-checklist-draft";
export const CHECKLISTS_EVENT = "mp-checklists-change";

export interface ChecklistsSnapshot {
  ready: boolean;
  saving: boolean;
  lists: Checklists;
  draft: ChecklistDraft;
  removed: Checklist | null;
}

export const UNREAD_CHECKLISTS: ChecklistsSnapshot = {
  ready: false,
  saving: true,
  lists: {},
  draft: EMPTY_DRAFT,
  removed: null,
};

let snapshot = UNREAD_CHECKLISTS;
let listsRaw: string | null | undefined;
let draftRaw: string | null | undefined;
let memoryOnly = false;

export function syncChecklists(): void {
  let nextLists: string | null;
  let nextDraft: string | null;
  try {
    nextLists = window.localStorage.getItem(CHECKLISTS_KEY);
    nextDraft = window.localStorage.getItem(CHECKLIST_DRAFT_KEY);
  } catch {
    memoryOnly = true;
    if (!snapshot.ready || snapshot.saving) snapshot = { ...snapshot, ready: true, saving: false };
    return;
  }
  if (memoryOnly) return;
  if (nextLists !== listsRaw) {
    listsRaw = nextLists;
    snapshot = { ...snapshot, ready: true, lists: parseChecklists(nextLists), removed: null };
  }
  if (nextDraft !== draftRaw) {
    draftRaw = nextDraft;
    snapshot = { ...snapshot, draft: parseDraft(nextDraft) };
  }
}

export function readChecklists(): ChecklistsSnapshot {
  if (!snapshot.ready) syncChecklists();
  return snapshot;
}

function commit(change: Partial<Pick<ChecklistsSnapshot, "lists" | "draft" | "removed">>): void {
  const next = { ...snapshot, ...change };
  const nextLists = JSON.stringify(next.lists);
  const nextDraft = JSON.stringify(next.draft);
  try {
    if (memoryOnly || next.lists !== snapshot.lists) window.localStorage.setItem(CHECKLISTS_KEY, nextLists);
    if (memoryOnly || next.draft !== snapshot.draft) window.localStorage.setItem(CHECKLIST_DRAFT_KEY, nextDraft);
    if (memoryOnly || next.lists !== snapshot.lists) listsRaw = nextLists;
    if (memoryOnly || next.draft !== snapshot.draft) draftRaw = nextDraft;
    memoryOnly = false;
  } catch {
    memoryOnly = true;
  }
  snapshot = { ...next, ready: true, saving: !memoryOnly };
  window.dispatchEvent(new Event(CHECKLISTS_EVENT));
}

function newId(): string {
  if (typeof crypto.randomUUID === "function") return crypto.randomUUID();
  return [...crypto.getRandomValues(new Uint8Array(16))].map((byte) => byte.toString(16).padStart(2, "0")).join("");
}

export function changeDraft(change: (draft: ChecklistDraft) => ChecklistDraft): void {
  syncChecklists();
  commit({ draft: change(snapshot.draft) });
}

export function startChecklist(defaultName: string): string | null {
  syncChecklists();
  const { draft, lists } = snapshot;
  if (draft.pieces.length === 0 || Object.keys(lists).length >= CHECKLISTS_MAX) return null;
  const id = newId();
  const now = new Date().toISOString();
  const list: Checklist = {
    id,
    title: cleanTitle(draft.title) || defaultName,
    code: cleanCode(draft.code),
    source: { type: "own", id: "" },
    pieces: draft.pieces,
    have: {},
    earlier: {},
    createdAt: now,
    updatedAt: now,
  };
  commit({ lists: { ...lists, [id]: list }, draft: EMPTY_DRAFT, removed: null });
  return id;
}

export function changeChecklist(id: string, change: (list: Checklist) => Checklist): void {
  syncChecklists();
  const { lists } = snapshot;
  if (!Object.hasOwn(lists, id)) return;
  const next = change(lists[id]);
  if (next === lists[id]) return;
  commit({ lists: { ...lists, [id]: { ...next, updatedAt: new Date().toISOString() } } });
}

export function removeChecklist(id: string): void {
  syncChecklists();
  if (!Object.hasOwn(snapshot.lists, id)) return;
  const lists = { ...snapshot.lists };
  const removed = lists[id];
  delete lists[id];
  commit({ lists, removed });
}

export function restoreChecklist(): void {
  syncChecklists();
  const { lists, removed } = snapshot;
  if (removed) commit({ lists: { ...lists, [removed.id]: removed }, removed: null });
}

function subscribe(onChange: () => void): () => void {
  const fromOtherTab = () => {
    syncChecklists();
    onChange();
  };
  window.addEventListener(CHECKLISTS_EVENT, onChange);
  window.addEventListener("storage", fromOtherTab);
  return () => {
    window.removeEventListener(CHECKLISTS_EVENT, onChange);
    window.removeEventListener("storage", fromOtherTab);
  };
}

export function useChecklists(): ChecklistsSnapshot {
  return useSyncExternalStore(subscribe, readChecklists, () => UNREAD_CHECKLISTS);
}
