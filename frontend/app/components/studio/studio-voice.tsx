"use client";

import { useSyncExternalStore } from "react";

const SPEAK_DELAY = 350;
const NOTICE_TIME = 4200;

export interface Notice {
  message: string;
}

export class StudioVoice {
  private spoken = "";
  private notice: Notice | null = null;
  private listeners = new Set<() => void>();
  private speakTimer = 0;
  private noticeTimer = 0;

  subscribe = (listener: () => void): (() => void) => {
    this.listeners.add(listener);
    return () => this.listeners.delete(listener);
  };

  readSpoken = (): string => this.spoken;

  readNotice = (): Notice | null => this.notice;

  private emit(): void {
    for (const listener of this.listeners) listener();
  }

  announce = (message: string): void => {
    window.clearTimeout(this.speakTimer);
    this.spoken = "";
    this.emit();
    this.speakTimer = window.setTimeout(() => {
      this.spoken = message;
      this.emit();
    }, SPEAK_DELAY);
  };

  notify = (message: string, hold = NOTICE_TIME): void => {
    window.clearTimeout(this.noticeTimer);
    this.notice = { message };
    this.emit();
    this.noticeTimer = window.setTimeout(this.dismiss, hold);
  };

  dismiss = (): void => {
    window.clearTimeout(this.noticeTimer);
    if (!this.notice) return;
    this.notice = null;
    this.emit();
  };

  dispose(): void {
    window.clearTimeout(this.speakTimer);
    window.clearTimeout(this.noticeTimer);
    this.listeners.clear();
  }
}

export function SpokenRegion({ voice }: { voice: StudioVoice }) {
  const spoken = useSyncExternalStore(voice.subscribe, voice.readSpoken, () => "");
  return (
    <p aria-live="polite" className="sr-only">
      {spoken}
    </p>
  );
}

export function NoticeChip({ voice, className }: { voice: StudioVoice; className?: string }) {
  const notice = useSyncExternalStore(voice.subscribe, voice.readNotice, () => null);
  return (
    <div role="status" className={className}>
      {notice && (
        <p className="w-fit max-w-full rounded-ctl border border-line-strong bg-chip px-3.5 py-2 text-center text-fine font-bold text-ink lg:text-left">
          {notice.message}
        </p>
      )}
    </div>
  );
}
