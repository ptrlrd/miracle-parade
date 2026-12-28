import { useLayoutEffect, useState, type RefObject } from "react";

export function useHelpOpen(help: RefObject<HTMLDetailsElement | null>): boolean {
  const [open, setOpen] = useState(false);

  useLayoutEffect(() => {
    const element = help.current;
    if (!element) return;
    const read = () => setOpen(element.open);
    read();
    element.addEventListener("toggle", read);
    return () => element.removeEventListener("toggle", read);
  }, [help]);

  return open;
}
