"use client";

import { useEffect, useRef } from "react";
import { paintBackground, type PhotoBackgroundId } from "@/lib/passport-backgrounds";
import { PHOTO_SIZE } from "@/lib/passport-photo";

export function PhotoBackdrop({
  id,
  width = PHOTO_SIZE.width,
  className,
}: {
  id: PhotoBackgroundId;
  width?: number;
  className?: string;
}) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const height = Math.round((width * PHOTO_SIZE.height) / PHOTO_SIZE.width);

  useEffect(() => {
    const context = canvas.current?.getContext("2d");
    if (context) paintBackground(id, context, width, height);
  }, [id, width, height]);

  return <canvas ref={canvas} width={width} height={height} aria-hidden className={className} />;
}
