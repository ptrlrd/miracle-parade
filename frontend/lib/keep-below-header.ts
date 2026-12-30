const GAP = 8;

export function keepBelowHeader(floating: HTMLElement | null): void {
  const header = document.querySelector("header");
  if (!floating || !header) return;
  const highest = header.getBoundingClientRect().bottom + GAP;
  if (floating.getBoundingClientRect().top >= highest) return;
  floating.style.top = `${highest}px`;
  floating.style.bottom = "auto";
}
