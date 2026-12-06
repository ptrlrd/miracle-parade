import type { UpdateEntry } from "@/types/game-data";
import { en, ref } from "./_helpers";

export const updates: UpdateEntry[] = [
  {
    id: "upd-008",
    date: "2026-12-02",
    patch: "0.3",
    entity: ref("planetoid", "glimmer-grotto"),
    change: "added",
    summary: en("added with its first spawn tables."),
  },
  {
    id: "upd-007",
    date: "2026-12-02",
    patch: "0.3",
    entity: ref("critter", "lantern-angler"),
    change: "added",
    summary: en("added. Sell price still unknown."),
  },
  {
    id: "upd-006",
    date: "2026-11-28",
    patch: "0.3",
    entity: ref("critter", "crystal-snail"),
    change: "verified",
    summary: en("rarity and sell price confirmed in game."),
  },
  {
    id: "upd-005",
    date: "2026-11-21",
    patch: "0.2",
    entity: ref("critter", "ember-firefly"),
    change: "corrected",
    summary: en("sell price corrected from 300 to 280."),
  },
  {
    id: "upd-004",
    date: "2026-11-19",
    patch: "0.2",
    entity: ref("neighbor", "quill"),
    change: "corrected",
    summary: en("birthday corrected to January 27."),
  },
  {
    id: "upd-003",
    date: "2026-11-14",
    patch: "0.2",
    entity: ref("crop", "moon-melon"),
    change: "updated",
    summary: en("growth time updated to 7 days."),
  },
  {
    id: "upd-002",
    date: "2026-11-10",
    patch: "0.2",
    entity: ref("furniture", "shell-chime"),
    change: "added",
    summary: en("added with its recipe."),
  },
  {
    id: "upd-001",
    date: "2026-11-03",
    patch: "0.2",
    entity: ref("neighbor", "fennick"),
    change: "added",
    summary: en("added with gift preferences."),
  },
];
