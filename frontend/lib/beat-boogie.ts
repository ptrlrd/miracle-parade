import type { Locale } from "@/i18n/locales";
import type { DataCell, DataSection, DataTable } from "@/lib/data-tables";
import { localize } from "@/lib/localize";

export const RHYTHM_TABLE = "rhythm-game";

type Row = Record<string, DataCell>;

export interface SongRow {
  name: string;
  tempo: number | null;
  notes: Record<string, number | null>;
}

export interface RankRow {
  song: string;
  c: number | null;
  b: number | null;
  a: number | null;
  s: number | null;
}

export interface Difficulty {
  key: string;
  label: string;
  ranks: RankRow[];
}

export interface BeatBoogieSongs {
  difficulties: { key: string; label: string }[];
  songs: SongRow[];
  ranksByDifficulty: Difficulty[];
}

function localizedText(cell: DataCell, locale: Locale): string {
  return typeof cell === "object" && cell !== null && !Array.isArray(cell) ? localize(cell, locale) : "";
}

function englishText(cell: DataCell): string {
  return typeof cell === "object" && cell !== null && !Array.isArray(cell) ? (cell.eng ?? "") : "";
}

function figure(cell: DataCell): number | null {
  return typeof cell === "number" ? cell : null;
}

function section(table: DataTable, id: string): DataSection | undefined {
  return table.sections.find((candidate) => candidate.id === id);
}

export function groupSongs(table: DataTable, locale: Locale): BeatBoogieSongs {
  const difficulties = new Map<string, string>();
  const songs = new Map<string, SongRow>();
  for (const row of section(table, "songs")?.rows ?? []) {
    const difficulty = englishText(row.difficulty);
    const song = englishText(row.song);
    if (!difficulty || !song) continue;
    if (!difficulties.has(difficulty)) difficulties.set(difficulty, localizedText(row.difficulty, locale));
    const held = songs.get(song) ?? { name: localizedText(row.song, locale), tempo: figure(row.tempo), notes: {} };
    held.notes[difficulty] = figure(row.notes);
    songs.set(song, held);
  }
  const ranksByDifficulty = [...difficulties].map(([key, label]) => ({
    key,
    label,
    ranks: (section(table, "ranks")?.rows ?? [])
      .filter((row: Row) => englishText(row.difficulty) === key)
      .map((row: Row) => ({
        song: localizedText(row.song, locale),
        c: figure(row.c),
        b: figure(row.b),
        a: figure(row.a),
        s: figure(row.s),
      })),
  }));
  return {
    difficulties: [...difficulties].map(([key, label]) => ({ key, label })),
    songs: [...songs.values()],
    ranksByDifficulty,
  };
}

export interface PickerSong {
  id: string;
  name: string;
  tempo: number | null;
  notes: Record<string, number | null>;
  ranks: Record<string, { c: number | null; b: number | null; a: number | null; s: number | null }>;
  jelly: Record<string, number | null>;
}

export function pickerSongs(table: DataTable, locale: Locale, stepKeys: readonly string[]): PickerSong[] {
  const songs = new Map<string, PickerSong>();
  for (const row of section(table, "songs")?.rows ?? []) {
    const id = englishText(row.song);
    const difficulty = englishText(row.difficulty);
    if (!id || !difficulty) continue;
    const held =
      songs.get(id) ??
      { id, name: localizedText(row.song, locale), tempo: figure(row.tempo), notes: {}, ranks: {}, jelly: {} };
    held.notes[difficulty] = figure(row.notes);
    songs.set(id, held);
  }
  for (const row of section(table, "ranks")?.rows ?? []) {
    const held = songs.get(englishText(row.song));
    const difficulty = englishText(row.difficulty);
    if (!held || !difficulty) continue;
    held.ranks[difficulty] = { c: figure(row.c), b: figure(row.b), a: figure(row.a), s: figure(row.s) };
  }
  for (const row of section(table, "jelly-rewards")?.rows ?? []) {
    const held = songs.get(englishText(row.song));
    if (!held) continue;
    for (const key of stepKeys) held.jelly[key] = figure(row[key]);
  }
  return [...songs.values()];
}
