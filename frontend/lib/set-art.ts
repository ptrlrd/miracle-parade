import { resolveRefs } from "@/lib/api";
import type { Entity, ScenePicture } from "@/types/game-data";

const SET_KINDS: ReadonlySet<Entity["kind"]> = new Set(["furniture-set", "outfit-set"]);

export async function withSetIcon<E extends Entity>(entity: E): Promise<E> {
  if (entity.icon || !SET_KINDS.has(entity.kind) || !("pieces" in entity)) return entity;
  const pieces = await resolveRefs(entity.pieces.slice(0, 6));
  const icon = pieces.find((piece) => piece.icon)?.icon;
  return icon ? { ...entity, icon } : entity;
}

const PICTURE_HOST = "https://cdn.miracleparade.com/";

export function sceneOf(set: Entity | undefined): ScenePicture | null {
  if (set?.kind !== "furniture-set" || !set.scene) return null;
  const { card, full } = set.scene;
  return [card, full].every((address) => address.startsWith(PICTURE_HOST)) ? set.scene : null;
}
