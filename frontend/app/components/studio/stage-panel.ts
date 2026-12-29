import { useEffect, useId, useRef, useState, type RefObject } from "react";
import { flushSync } from "react-dom";

export type StagePanelName = "pose" | "background";

export function closesPanel(target: EventTarget | null, shell: HTMLElement | null): boolean {
  const element = target as HTMLElement | null;
  if (!element || typeof element.closest !== "function") return true;
  if (element.closest("dialog, [role=dialog]")) return false;
  return element.tagName === "BODY" || Boolean(shell?.contains(element));
}

export function useStagePanel(shell: RefObject<HTMLElement | null>, blocked: boolean) {
  const id = useId();
  const [open, setOpen] = useState<StagePanelName | null>(null);
  const opener = useRef<HTMLElement | null>(null);
  const clothesScroll = useRef(0);

  const close = () => {
    flushSync(() => setOpen(null));
    window.scrollTo({ top: clothesScroll.current, behavior: "instant" });
    opener.current?.focus({ preventScroll: true });
  };
  const toggle = (name: StagePanelName, button: HTMLElement) => {
    if (open === name) {
      close();
      return;
    }
    if (open === null) clothesScroll.current = window.scrollY;
    opener.current = button;
    setOpen(name);
  };

  const closing = useRef(close);
  useEffect(() => {
    closing.current = close;
  });
  useEffect(() => {
    if (open === null || blocked) return;
    const escape = (event: KeyboardEvent) => {
      if (event.key !== "Escape" || event.defaultPrevented || !closesPanel(event.target, shell.current)) return;
      event.preventDefault();
      closing.current();
    };
    window.addEventListener("keydown", escape);
    return () => window.removeEventListener("keydown", escape);
  }, [open, blocked, shell]);

  return { id, open, toggle, close };
}
