import { ChevronRight } from "lucide-react";

export function BoardRules({ title, rules }: { title: string; rules: string[] }) {
  return (
    <details className="group rounded-ctl bg-note">
      <summary className="flex min-h-11 cursor-pointer list-none items-center gap-2 px-3.5 font-display font-extrabold [&::-webkit-details-marker]:hidden">
        <ChevronRight
          aria-hidden
          className="size-4 flex-none transition-transform duration-150 group-open:rotate-90"
          strokeWidth={2.6}
        />
        {title}
      </summary>
      <ul className="flex list-disc flex-col gap-1 pr-3.5 pb-3 pl-10 text-small">
        {rules.map((rule) => (
          <li key={rule}>{rule}</li>
        ))}
      </ul>
    </details>
  );
}
