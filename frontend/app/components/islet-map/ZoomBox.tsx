"use client";

import { useRef, type PointerEvent, type ReactNode } from "react";
import type { Share } from "@/lib/islet-map";

const BOX = 112;
export const ZOOM = 3;

export function ZoomBox({
  at,
  width,
  height,
  label,
  onDrag,
  children,
}: {
  at: Share | null;
  width: number;
  height: number;
  label: string;
  onDrag: (right: number, down: number) => void;
  children: ReactNode;
}) {
  const from = useRef<{ x: number; y: number } | null>(null);
  const center = at ?? { left: 0.5, top: 0.5 };

  function drag(event: PointerEvent<HTMLDivElement>) {
    if (!from.current) return;
    onDrag((event.clientX - from.current.x) / ZOOM, (event.clientY - from.current.y) / ZOOM);
    from.current = { x: event.clientX, y: event.clientY };
  }

  function drop() {
    from.current = null;
  }

  return (
    <div
      role="img"
      aria-label={label}
      data-zoom
      onPointerDown={(event) => {
        if (!at) return;
        event.currentTarget.setPointerCapture(event.pointerId);
        from.current = { x: event.clientX, y: event.clientY };
      }}
      onPointerMove={drag}
      onPointerUp={drop}
      onPointerCancel={drop}
      className="relative size-28 flex-none touch-none overflow-hidden rounded-ctl border border-line-strong bg-ground-deep"
    >
      <div
        className="pointer-events-none absolute"
        style={{
          width: width * ZOOM,
          height: height * ZOOM,
          left: BOX / 2 - 1 - center.left * width * ZOOM,
          top: BOX / 2 - 1 - center.top * height * ZOOM,
        }}
      >
        {children}
      </div>
      {at && (
        <svg aria-hidden viewBox="-56 -56 112 112" className="pointer-events-none absolute inset-0 size-full">
          {["stroke-paper", "stroke-ink"].map((tone, layer) => (
            <g key={tone} fill="none" strokeWidth={layer === 0 ? 5 : 2} strokeLinecap="round" className={tone}>
              <circle r="13" />
              <path d="M0-22V-6M0 6V22M-22 0H-6M6 0H22" />
            </g>
          ))}
        </svg>
      )}
    </div>
  );
}
