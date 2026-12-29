"use client";

import { useId } from "react";
import { updatePrefs, type SetFeatures, type StudioQuality } from "@/app/components/character/studio-prefs-store";
import { chipClasses } from "@/app/components/ui";
import { StudioDialog } from "./StudioDialog";
import { useStudio, useStudioNames } from "./studio-context";

function Choice<T extends string>({
  legend,
  hint,
  options,
  value,
  onChange,
}: {
  legend: string;
  hint?: string;
  options: readonly { id: T; label: string }[];
  value: T;
  onChange: (id: T) => void;
}) {
  const name = useId();
  return (
    <fieldset className="mb-5 last:mb-0">
      <legend className="mb-2 text-small font-extrabold">{legend}</legend>
      <div className="flex flex-wrap gap-1.5">
        {options.map((option) => (
          <label key={option.id} className={`${chipClasses({ pressed: value === option.id, roomy: true })} has-focus-visible:outline-[3px] has-focus-visible:outline-focus`}>
            <input
              type="radio"
              name={name}
              value={option.id}
              checked={value === option.id}
              onChange={() => onChange(option.id)}
              className="sr-only"
            />
            {option.label}
          </label>
        ))}
      </div>
      {hint && <p className="mt-2 text-fine text-muted">{hint}</p>}
    </fieldset>
  );
}

export type SettingsPart = "quality" | "sets";

export function StudioSettings({ part, onClose }: { part: SettingsPart; onClose: () => void }) {
  const { prefs } = useStudio();
  const { t } = useStudioNames();
  return (
    <StudioDialog title={t(part === "sets" ? "settings.setFeatures" : "settings.quality")} onClose={onClose}>
      {part === "quality" && <Choice<StudioQuality>
        legend={t("settings.quality")}
        hint={t("settings.qualityHint")}
        options={[
          { id: "auto", label: t("settings.auto") },
          { id: "hd", label: t("settings.hd") },
          { id: "lite", label: t("settings.lite") },
        ]}
        value={prefs.quality}
        onChange={(quality) => updatePrefs({ quality })}
      />}
      {part === "sets" && (
        <Choice<SetFeatures>
          legend={t("settings.setFeatures")}
          options={[
            { id: "set", label: t("settings.setFeaturesSet") },
            { id: "mine", label: t("settings.setFeaturesMine") },
          ]}
          value={prefs.setFeatures}
          onChange={(setFeatures) => updatePrefs({ setFeatures })}
        />
      )}
    </StudioDialog>
  );
}
