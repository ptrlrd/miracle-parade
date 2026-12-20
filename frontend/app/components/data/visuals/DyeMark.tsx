import { cn } from "@/lib/cn";

const DYE: Partial<Record<string, { fill: string; ring: string }>> = {
  White: { fill: "bg-dye-white", ring: "border-dye-white" },
  Red: { fill: "bg-dye-red", ring: "border-dye-red" },
  Pink: { fill: "bg-dye-pink", ring: "border-dye-pink" },
  Purple: { fill: "bg-dye-purple", ring: "border-dye-purple" },
  Blue: { fill: "bg-dye-blue", ring: "border-dye-blue" },
  Teal: { fill: "bg-dye-teal", ring: "border-dye-teal" },
  Green: { fill: "bg-dye-green", ring: "border-dye-green" },
  Yellow: { fill: "bg-dye-yellow", ring: "border-dye-yellow" },
  Orange: { fill: "bg-dye-orange", ring: "border-dye-orange" },
  Black: { fill: "bg-dye-black", ring: "border-dye-black" },
};

export function DyeDot({ dye, className }: { dye: string; className?: string }) {
  return (
    <span
      aria-hidden
      className={cn("flex-none rounded-full border-2 border-line-strong", DYE[dye]?.fill ?? "bg-line", className)}
    />
  );
}

export function DyeBadge({ dye, icon, className }: { dye: string; icon: string | null; className?: string }) {
  return (
    <span
      aria-hidden
      className={cn(
        "flex size-10 flex-none items-center justify-center rounded-full border-[3px] bg-chip outline outline-1 outline-line-strong",
        DYE[dye]?.ring ?? "border-line",
        className,
      )}
    >
      {icon ? (
        // eslint-disable-next-line @next/next/no-img-element
        <img src={icon} alt="" width={32} height={32} loading="lazy" decoding="async" className="size-8 object-contain" />
      ) : (
        <span className={cn("size-3.5 rounded-full", DYE[dye]?.fill ?? "bg-line")} />
      )}
    </span>
  );
}
