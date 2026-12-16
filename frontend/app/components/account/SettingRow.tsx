import { useId, type ReactNode } from "react";
import { LeafHeading } from "@/app/components/ui";
import { cn } from "@/lib/cn";

export function SettingGroup({ title, children }: { title: ReactNode; children: ReactNode }) {
  const id = useId();
  return (
    <section aria-labelledby={id} className="min-w-0">
      <LeafHeading id={id} title={title} tone="action" className="mb-1" />
      <div className="border-t-2 border-dashed border-rule">{children}</div>
    </section>
  );
}

export function SettingRow({
  label,
  description,
  children,
  stacked = false,
}: {
  label: ReactNode;
  description?: ReactNode;
  children?: ReactNode;
  stacked?: boolean;
}) {
  return (
    <div
      className={cn(
        "grid gap-x-8 gap-y-3 border-b-2 border-dashed border-rule py-4",
        !stacked && "sm:grid-cols-[minmax(0,1fr)_auto] sm:items-center",
      )}
    >
      <div className="min-w-0 max-w-measure">
        <h3>{label}</h3>
        {description && <div className="mt-1 text-small text-muted">{description}</div>}
      </div>
      {children && (
        <div className={cn("flex min-w-0 flex-wrap items-center gap-2", !stacked && "sm:justify-end")}>
          {children}
        </div>
      )}
    </div>
  );
}
