"use client";

import { useSocial } from "@/app/components/blueprints/social-store";
import { EditAvatarButton } from "@/app/components/character/MyAvatar";

export function OwnerAvatarLink({ handle }: { handle: string }) {
  const social = useSocial();
  if (social.status !== "ready" || social.me.profile?.handle !== handle) return null;
  return <EditAvatarButton returnKey={`creator:${handle}`} className="self-start" />;
}
