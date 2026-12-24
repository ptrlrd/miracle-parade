import { useNeighborScene } from "@/app/components/tools/photo-scene";
import { STUDIO_PATH, fullSearch, isPoseId } from "@/lib/character";
import { withWho } from "@/lib/dress-characters";
import type { NeighborPortrait } from "@/lib/passport-neighbor";
import { viewParam } from "@/lib/passport-view";
import type { PhotoView } from "@/lib/photo-view";
import { withReturn } from "@/lib/studio-return";

export type DressSource =
  | { kind: "neighbor"; portrait: NeighborPortrait }
  | { kind: "own"; pose: string | null; view: PhotoView | null }
  | null;

function withCam(search: string, view: PhotoView | null): string {
  if (!view) return search;
  const params = new URLSearchParams(search);
  params.set("cam", viewParam(view));
  return `?${params.toString()}`;
}

export function useDressHref(source: DressSource): string {
  const scene = useNeighborScene(source?.kind === "neighbor" ? source.portrait.who : null);
  if (source?.kind === "neighbor") {
    const { who, look, pose, view } = source.portrait;
    const base = scene.manifest ? fullSearch(scene.manifest, look, pose) : "";
    return withReturn(`${STUDIO_PATH}${withWho(who, withCam(base, view))}`, "passport");
  }
  if (source?.kind === "own") {
    const params = new URLSearchParams();
    if (isPoseId(source.pose)) params.set("pose", source.pose);
    const search = params.size > 0 ? `?${params.toString()}` : "";
    return withReturn(`${STUDIO_PATH}${withCam(search, source.view)}`, "passport");
  }
  return withReturn(STUDIO_PATH, "passport");
}
