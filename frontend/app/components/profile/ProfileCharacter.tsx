"use client";

import dynamic from "next/dynamic";
import type { CameraPreset } from "@/app/components/model/character-scene";

const ProfileLook = dynamic(() => import("./ProfileLook"), {
  ssr: false,
  loading: () => <div aria-hidden className="h-full w-full motion-safe:animate-pulse" />,
});

export const SAMPLE_WEARING = [60361, 60362, 60363, 60364];

export function ProfileCharacter({
  wearing,
  name,
  className,
  cameraPreset,
  autoRotate,
}: {
  wearing: number[];
  name: string;
  className?: string;
  cameraPreset?: CameraPreset;
  autoRotate?: boolean;
}) {
  return (
    <ProfileLook wearing={wearing} name={name} className={className} cameraPreset={cameraPreset} autoRotate={autoRotate} />
  );
}
