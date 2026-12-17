import type { Look } from "@/lib/character";
import { savedCharacterPieces } from "@/lib/profile-details";

export interface WearingSyncInput {
  signedIn: boolean;
  current: readonly string[] | null;
  look: Look | null;
  slots: readonly { id: string; bodyLook: boolean }[];
  refOf: (id: number) => string;
  known: (ref: string) => boolean;
}

export function wearingUpdate(input: WearingSyncInput): string[] | null {
  if (!input.signedIn || input.current === null || !input.look) return null;
  const refs = savedCharacterPieces(input.look.pieces, input.slots, input.refOf, input.known);
  if (refs.length === 0) return null;
  const same = refs.length === input.current.length && refs.every((ref, at) => ref === input.current![at]);
  return same ? null : refs;
}

export function wearingSignature(userId: string, look: Look): string {
  return `${userId}:${JSON.stringify(look)}`;
}
