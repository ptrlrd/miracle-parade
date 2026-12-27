import { useEffect, useLayoutEffect, useState } from "react";

export function useSpace() {
  const [box, setBox] = useState<HTMLDivElement | null>(null);
  const [space, setSpace] = useState({ width: 0, height: 0 });
  useLayoutEffect(() => {
    if (!box) return;
    const observer = new ResizeObserver(() => {
      if (box.clientWidth > 0) setSpace({ width: box.clientWidth, height: box.clientHeight });
    });
    observer.observe(box);
    return () => observer.disconnect();
  }, [box]);
  return { setBox, space };
}

export function useVisibleHeight() {
  const [view, setView] = useState<{ height: number; top: number } | null>(null);
  useEffect(() => {
    const visual = window.visualViewport;
    if (!visual) return;
    const read = () => {
      if (visual.scale === 1) setView({ height: visual.height, top: visual.offsetTop });
    };
    read();
    visual.addEventListener("resize", read);
    visual.addEventListener("scroll", read);
    return () => {
      visual.removeEventListener("resize", read);
      visual.removeEventListener("scroll", read);
    };
  }, []);
  return view;
}
