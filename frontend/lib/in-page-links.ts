export interface ClickFacts {
  button: number;
  metaKey: boolean;
  ctrlKey: boolean;
  shiftKey: boolean;
  altKey: boolean;
  defaultPrevented: boolean;
}

export const LONG_JUMP_SCREENS = 3;

export function isPlainClick(click: ClickFacts): boolean {
  return (
    !click.defaultPrevented &&
    click.button === 0 &&
    !click.metaKey &&
    !click.ctrlKey &&
    !click.shiftKey &&
    !click.altKey
  );
}

export function hashTargetId(href: string | null): string | null {
  if (!href || !href.startsWith("#")) return null;
  const raw = href.slice(1);
  try {
    return decodeURIComponent(raw);
  } catch {
    return null;
  }
}

export function jumpBehavior(distance: number, screen: number, reducedMotion: boolean): "instant" | "smooth" {
  if (reducedMotion) return "instant";
  return Math.abs(distance) > screen * LONG_JUMP_SCREENS ? "instant" : "smooth";
}

export const IN_PAGE_HANDLER_KEY = "__inPageClick";

export const IN_PAGE_LINKS_SCRIPT = `(function(){function h(e){if(e.defaultPrevented||e.button||e.metaKey||e.ctrlKey||e.shiftKey||e.altKey)return;var a=e.target&&e.target.closest&&e.target.closest("a");if(!a||(a.target&&a.target!=="_self")||a.hasAttribute("download"))return;var r=a.getAttribute("href");if(!r||r.charAt(0)!=="#")return;var id;try{id=decodeURIComponent(r.slice(1))}catch(x){return}var t=id?document.getElementById(id):document.documentElement;if(!t)return;e.preventDefault();var s=window.innerHeight,y=id?t.getBoundingClientRect().top:-window.scrollY,m=Math.abs(y)>s*${LONG_JUMP_SCREENS}?"instant":"smooth";try{if(matchMedia("(prefers-reduced-motion: reduce)").matches)m="instant"}catch(x){}if(id)t.scrollIntoView({behavior:m,block:"start"});else window.scrollTo({top:0,behavior:m});var l=location,n=l.pathname+l.search+(id?r:"");if(n!==l.pathname+l.search+l.hash){history.replaceState(history.state,"",n);window.dispatchEvent(new HashChangeEvent("hashchange"))}}window.${IN_PAGE_HANDLER_KEY}=h;document.addEventListener("click",h)})()`;
