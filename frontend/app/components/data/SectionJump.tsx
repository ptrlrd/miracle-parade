"use client";

import { Select } from "@/app/components/ui";

export interface JumpSection {
  id: string;
  title: string;
  count: number;
}

const GROUP_BREAK = ": ";

function grouped(sections: JumpSection[]): { name: string; sections: (JumpSection & { short: string })[] }[] {
  const groups: { name: string; sections: (JumpSection & { short: string })[] }[] = [];
  for (const section of sections) {
    const at = section.title.indexOf(GROUP_BREAK);
    const name = at > 0 ? section.title.slice(0, at) : section.title;
    const short = at > 0 ? section.title.slice(at + GROUP_BREAK.length) : section.title;
    const last = groups[groups.length - 1];
    if (last && last.name === name) last.sections.push({ ...section, short });
    else groups.push({ name, sections: [{ ...section, short }] });
  }
  return groups;
}

export function SectionJump({
  label,
  placeholder,
  sections,
  className,
}: {
  label: string;
  placeholder: string;
  sections: JumpSection[];
  className?: string;
}) {
  const groups = grouped(sections);
  return (
    <label className={className}>
      <span className="sr-only">{label}</span>
      <Select
        value=""
        onChange={(event) => {
          const target = document.getElementById(event.target.value);
          if (!target) return;
          const still = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
          target.scrollIntoView({ block: "start", behavior: still ? "auto" : "smooth" });
          window.history.replaceState(window.history.state, "", `#${event.target.value}`);
        }}
        className="w-full sm:w-96"
      >
        <option value="" disabled>
          {placeholder}
        </option>
        {groups.map((group) =>
          group.sections.length > 1 ? (
            <optgroup key={group.name} label={group.name}>
              {group.sections.map((section) => (
                <option key={section.id} value={section.id}>
                  {section.short} ({section.count})
                </option>
              ))}
            </optgroup>
          ) : (
            <option key={group.sections[0].id} value={group.sections[0].id}>
              {group.sections[0].title} ({group.sections[0].count})
            </option>
          ),
        )}
      </Select>
    </label>
  );
}
