import { useEffect, useState } from "react";

export const PLANET_SAVED_EVENT = "mp-planet-saved";

export function announcePlanetSaved(): void {
  window.dispatchEvent(new Event(PLANET_SAVED_EVENT));
}

export function usePlanetSaves(): number {
  const [saves, setSaves] = useState(0);
  useEffect(() => {
    const onSaved = () => setSaves((count) => count + 1);
    window.addEventListener(PLANET_SAVED_EVENT, onSaved);
    return () => window.removeEventListener(PLANET_SAVED_EVENT, onSaved);
  }, []);
  return saves;
}
