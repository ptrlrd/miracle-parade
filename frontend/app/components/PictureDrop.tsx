"use client";

import { useEffect, useRef, useState, type ClipboardEvent, type DragEvent, type ReactNode } from "react";
import { cn } from "@/lib/cn";

export function imagesFrom(files: FileList | readonly File[] | null | undefined): File[] {
  return files ? [...files].filter((file) => file.type.startsWith("image/")) : [];
}

export function imagesFromPaste(event: {
  defaultPrevented: boolean;
  clipboardData: { files: FileList | readonly File[] } | null;
}): File[] {
  return event.defaultPrevented ? [] : imagesFrom(event.clipboardData?.files);
}

export function takePaste(
  event: { clipboardData: { files: FileList | readonly File[] } | null; preventDefault: () => void },
  onFiles: (files: File[]) => void,
): boolean {
  const files = imagesFrom(event.clipboardData?.files);
  if (files.length === 0) return false;
  event.preventDefault();
  onFiles(files);
  return true;
}

export function usePictureDrop(onFiles: (files: File[]) => void) {
  const [over, setOver] = useState(false);

  const handlers = {
    onDragOver(event: DragEvent<HTMLElement>) {
      event.preventDefault();
      setOver(true);
    },
    onDragLeave() {
      setOver(false);
    },
    onDrop(event: DragEvent<HTMLElement>) {
      event.preventDefault();
      setOver(false);
      const files = imagesFrom(event.dataTransfer.files);
      if (files.length > 0) onFiles(files);
    },
    onPaste(event: ClipboardEvent<HTMLElement>) {
      takePaste(event, onFiles);
    },
  };

  return { over, handlers };
}

export function usePicturePasteAnywhere(onFiles: (files: File[]) => void) {
  const latest = useRef(onFiles);
  useEffect(() => {
    latest.current = onFiles;
  });
  useEffect(() => {
    function pasted(event: globalThis.ClipboardEvent) {
      const files = imagesFromPaste(event);
      if (files.length === 0) return;
      event.preventDefault();
      latest.current(files);
    }
    window.addEventListener("paste", pasted);
    return () => window.removeEventListener("paste", pasted);
  }, []);
}

export function PictureDropBox({
  onFiles,
  hint,
  children,
}: {
  onFiles: (files: File[]) => void;
  hint: string;
  children: ReactNode;
}) {
  const { over, handlers } = usePictureDrop(onFiles);

  return (
    <div
      {...handlers}
      className={cn(
        "flex min-w-0 flex-col gap-2 rounded-ctl border-2 border-dashed p-3 transition-colors duration-150",
        over ? "border-action bg-note" : "border-line",
      )}
    >
      {children}
      <p className="text-fine text-muted">{hint}</p>
    </div>
  );
}
