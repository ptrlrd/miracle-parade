export interface GridSpot {
  at: number;
  total: number;
  columns: number;
  rtl?: boolean;
}

export function gridStep(key: string, { at, total, columns, rtl = false }: GridSpot): number | null {
  if (total === 0) return null;
  const last = total - 1;
  const onLastRow = Math.floor(at / columns) === Math.floor(last / columns);
  switch (key) {
    case "ArrowRight":
      return Math.max(0, Math.min(last, at + (rtl ? -1 : 1)));
    case "ArrowLeft":
      return Math.max(0, Math.min(last, at + (rtl ? 1 : -1)));
    case "ArrowDown":
      return onLastRow ? at : Math.min(last, at + columns);
    case "ArrowUp":
      return at < columns ? at : at - columns;
    case "Home":
      return 0;
    case "End":
      return last;
    default:
      return null;
  }
}
