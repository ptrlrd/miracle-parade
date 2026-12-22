"use client";

import { useId, useState } from "react";
import { Segmented, Select } from "@/app/components/ui";
import type { PickerSong } from "@/lib/beat-boogie";

export interface SongPickerLabels {
  heading: string;
  song: string;
  difficulty: string;
  tempo: string;
  notes: string;
  ranksTitle: string;
  jellyTitle: string;
  ranks: { key: "c" | "b" | "a" | "s"; label: string }[];
  steps: { key: string; label: string }[];
}

export function SongPicker({
  songs,
  difficulties,
  labels,
  lang,
}: {
  songs: PickerSong[];
  difficulties: { key: string; label: string }[];
  labels: SongPickerLabels;
  lang: string;
}) {
  const id = useId();
  const [songId, setSongId] = useState(songs[0]?.id ?? "");
  const [difficulty, setDifficulty] = useState(difficulties[0]?.key ?? "");
  const song = songs.find((each) => each.id === songId) ?? songs[0];
  if (!song) return null;
  const number = new Intl.NumberFormat(lang);
  const shown = (value: number | null | undefined) => (typeof value === "number" ? number.format(value) : "");
  const ranks = song.ranks[difficulty];
  const steps = labels.steps.filter((step) => typeof song.jelly[step.key] === "number");
  return (
    <section aria-labelledby={`${id}-title`} className="flex flex-col gap-4 rounded-callout bg-ground-deep p-4 sm:p-6">
      <h2 id={`${id}-title`} className="text-headline">
        {labels.heading}
      </h2>
      <div className="grid gap-3 sm:grid-cols-[minmax(0,1fr)_auto] sm:items-end sm:gap-5">
        <label className="flex min-w-0 flex-col gap-1.5">
          <span className="text-small font-bold text-muted">{labels.song}</span>
          <Select value={song.id} onChange={(event) => setSongId(event.target.value)} className="w-full">
            {songs.map((each) => (
              <option key={each.id} value={each.id}>
                {each.name}
              </option>
            ))}
          </Select>
        </label>
        <Segmented
          legend={labels.difficulty}
          name={`${id}-difficulty`}
          options={difficulties.map((each) => ({ value: each.key, label: each.label }))}
          value={difficulty}
          onChange={setDifficulty}
        />
      </div>
      <dl className="grid grid-cols-2 gap-x-6 gap-y-2 sm:flex sm:gap-x-10">
        <div>
          <dt className="text-small font-bold text-muted">{labels.tempo}</dt>
          <dd className="font-display text-headline tabular-nums">{shown(song.tempo)}</dd>
        </div>
        <div>
          <dt className="text-small font-bold text-muted">{labels.notes}</dt>
          <dd className="font-display text-headline tabular-nums">{shown(song.notes[difficulty])}</dd>
        </div>
      </dl>
      {ranks && (
        <div>
          <h3 className="mb-2 text-subhead">{labels.ranksTitle}</h3>
          <dl className="grid grid-cols-4 gap-x-2 border-t-2 border-ink">
            {labels.ranks.map((rank) => (
              <div key={rank.key} className="min-w-0 border-b border-line py-2">
                <dt className="text-small font-bold text-muted">{rank.label}</dt>
                <dd className="font-display text-lead font-extrabold tabular-nums">{shown(ranks[rank.key])}</dd>
              </div>
            ))}
          </dl>
        </div>
      )}
      {steps.length > 0 && (
        <div>
          <h3 className="mb-2 text-subhead">{labels.jellyTitle}</h3>
          <dl className="grid grid-cols-3 gap-x-4 border-t-2 border-ink sm:grid-cols-5 lg:grid-cols-9">
            {steps.map((step) => (
              <div key={step.key} className="min-w-0 border-b border-line py-2">
                <dt className="text-small font-bold text-muted">{step.label}</dt>
                <dd className="font-display text-lead font-extrabold tabular-nums">{shown(song.jelly[step.key])}</dd>
              </div>
            ))}
          </dl>
        </div>
      )}
    </section>
  );
}
