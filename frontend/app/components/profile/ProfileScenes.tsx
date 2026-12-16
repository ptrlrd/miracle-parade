import type { ReactNode } from "react";
import { ProfileCharacter } from "./ProfileCharacter";
import { cn } from "@/lib/cn";

export type SceneVariant = "a" | "b" | "c";

export function PortraitCard({ wearing, name, className }: { wearing: number[]; name: string; className?: string }) {
  return (
    <div className={cn("infobox-pic section-clothing h-80 w-full overflow-hidden sm:h-[26rem]", className)}>
      <ProfileCharacter wearing={wearing} name={name} className="h-full" />
    </div>
  );
}

export function RoundPortrait({ wearing, name }: { wearing: number[]; name: string }) {
  return (
    <div className="section-clothing size-32 shrink-0 overflow-hidden rounded-full bg-tile-blue">
      <ProfileCharacter wearing={wearing} name={name} cameraPreset="close" autoRotate={false} className="h-full" />
    </div>
  );
}

export function PlanetHeader({
  wearing,
  name,
  handle,
  greeting,
  galaxy,
  planet,
  action,
}: {
  wearing: number[];
  name: string;
  handle: string;
  greeting?: string;
  galaxy?: string;
  planet?: string;
  action: ReactNode;
}) {
  return (
    <section
      aria-label={name}
      className="relative isolate grid min-h-[38rem] overflow-hidden rounded-panel bg-tile-blue sm:min-h-[30rem]"
    >
      <div
        aria-hidden
        className="absolute top-[calc(100%-7rem)] left-1/2 -z-10 aspect-square w-[230%] -translate-x-1/2 rounded-full border-4 border-tag-positive-ink/40 bg-tag-positive sm:w-[110%]"
      />
      <div aria-hidden className="absolute bottom-5 left-[34%] -z-10 flex gap-8 sm:left-[38%]">
        <span className="size-3 rounded-full bg-highlight" />
        <span className="size-2.5 rounded-full bg-action" />
        <span className="size-3 rounded-full bg-highlight" />
        <span className="size-2 rounded-full bg-tag-positive-ink" />
      </div>
      <div className="absolute inset-x-0 top-[15rem] bottom-[5.75rem] sm:top-4 mx-auto w-3/5 sm:w-[22rem]">
        <ProfileCharacter wearing={wearing} name={name} className="h-full" />
      </div>
      <div className="relative z-10 flex max-w-[16rem] flex-col gap-1.5 self-start p-4 sm:max-w-sm sm:p-6">
        <h1 className="break-words">{name}</h1>
        <p className="text-small font-bold text-muted">@{handle}</p>
        {greeting && (
          <p className="mt-1 break-words border-t-2 border-dotted border-ink/50 pt-2 text-base font-bold">{greeting}</p>
        )}
        <div className="mt-2 sm:hidden">{action}</div>
      </div>
      <div className="relative z-10 flex flex-col items-end gap-0.5 self-end p-4 text-end sm:p-6">
        {galaxy && <p className="text-small font-bold">{galaxy}</p>}
        {planet && (
          <p className="border-t-2 border-dotted border-ink/50 pt-1 text-lead font-extrabold break-words text-ink">{planet}</p>
        )}
      </div>
      <div className="absolute end-3 top-3 z-10 hidden sm:end-5 sm:top-5 sm:block">{action}</div>
    </section>
  );
}
