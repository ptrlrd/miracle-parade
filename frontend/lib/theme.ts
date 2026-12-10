export const THEMES = ["starlight", "daylight", "trixie", "trixie-kookoo", "trixie-flock"] as const;
export type Theme = (typeof THEMES)[number];
export const DEFAULT_THEME: Theme = "starlight";
export const THEME_STORAGE_KEY = "mp-theme";
const THEME_EVENT = "mp-theme-change";

export const THEME_COLOR: Record<Theme, string> = {
  starlight: "#3b2e27",
  daylight: "#3b2e27",
  trixie: "#414d60",
  "trixie-kookoo": "#414d60",
  "trixie-flock": "#414d60",
};

export const THEME_INIT_SCRIPT = `(function(){try{var t=localStorage.getItem("${THEME_STORAGE_KEY}");if(t==="daylight"||t==="starlight"||t==="trixie"||t==="trixie-kookoo"||t==="trixie-flock")document.documentElement.setAttribute("data-theme",t)}catch(e){}})()`;

export function isTheme(value: unknown): value is Theme {
  return (THEMES as readonly unknown[]).includes(value);
}

export function readTheme(): Theme {
  const attr = document.documentElement.getAttribute("data-theme");
  return isTheme(attr) ? attr : DEFAULT_THEME;
}

export function syncThemeColor(): void {
  const color = getComputedStyle(document.documentElement).getPropertyValue("--bar").trim();
  const meta = document.querySelector('meta[name="theme-color"]');
  if (color && meta && meta.getAttribute("content") !== color) meta.setAttribute("content", color);
}

export function applyTheme(theme: Theme): void {
  document.documentElement.setAttribute("data-theme", theme);
  try {
    localStorage.setItem(THEME_STORAGE_KEY, theme);
  } catch {
  }
  syncThemeColor();
  window.dispatchEvent(new Event(THEME_EVENT));
}

export function restoreTheme(): void {
  let saved: string | null = null;
  try {
    saved = localStorage.getItem(THEME_STORAGE_KEY);
  } catch {
    return;
  }
  if (isTheme(saved) && saved !== readTheme()) applyTheme(saved);
}

export function subscribeTheme(onChange: () => void): () => void {
  window.addEventListener(THEME_EVENT, onChange);
  return () => {
    window.removeEventListener(THEME_EVENT, onChange);
  };
}
