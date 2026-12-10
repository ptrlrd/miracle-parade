export const LOOKS = ["dark", "light"] as const;
export type Look = (typeof LOOKS)[number];
export const DEFAULT_LOOK: Look = "dark";
export const LOOK_STORAGE_KEY = "mp-look";
export const OLD_THEME_STORAGE_KEY = "mp-theme";
const LOOK_EVENT = "mp-look-change";

export function isLook(value: unknown): value is Look {
  return (LOOKS as readonly unknown[]).includes(value);
}

export function chosenLook(saved: string | null, old: string | null): Look | null {
  if (isLook(saved)) return saved;
  return old === "daylight" ? "light" : null;
}

export function lookFor(saved: string | null, old: string | null, prefersLight: boolean): Look {
  return chosenLook(saved, old) ?? (prefersLight ? "light" : DEFAULT_LOOK);
}

export const LOOK_INIT_SCRIPT = `(function(){var d=document.documentElement,t=null;try{var s=localStorage,o=s.getItem("${OLD_THEME_STORAGE_KEY}");t=s.getItem("${LOOK_STORAGE_KEY}");if(t!=="dark"&&t!=="light")t=o==="daylight"?"light":null;if(o!==null){s.removeItem("${OLD_THEME_STORAGE_KEY}");if(t)s.setItem("${LOOK_STORAGE_KEY}",t)}}catch(e){}if(!t){try{t=matchMedia("(prefers-color-scheme: light)").matches?"light":"dark"}catch(e){t="dark"}}d.setAttribute("data-theme",t)})()`;

export function readLook(): Look {
  const attr = document.documentElement.getAttribute("data-theme");
  return isLook(attr) ? attr : DEFAULT_LOOK;
}

export function otherLook(look: Look): Look {
  return look === "dark" ? "light" : "dark";
}

export function applyLook(look: Look): void {
  document.documentElement.setAttribute("data-theme", look);
  try {
    localStorage.setItem(LOOK_STORAGE_KEY, look);
  } catch {
  }
  window.dispatchEvent(new Event(LOOK_EVENT));
}

export function subscribeLook(onChange: () => void): () => void {
  window.addEventListener(LOOK_EVENT, onChange);
  return () => {
    window.removeEventListener(LOOK_EVENT, onChange);
  };
}
