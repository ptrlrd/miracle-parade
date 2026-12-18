export const SEARCH_SETTLE_MS = 1500;
export const SEARCH_MIN_LENGTH = 2;

export function createSearchReporter(
  report: (query: string, results: number) => void,
  delay = SEARCH_SETTLE_MS,
) {
  let timer: ReturnType<typeof setTimeout> | null = null;
  let last = "";
  const cancel = () => {
    if (timer) clearTimeout(timer);
    timer = null;
  };
  return {
    update(query: string, results: number | null) {
      cancel();
      const text = query.trim();
      if (results === null || text.length < SEARCH_MIN_LENGTH || text === last) return;
      timer = setTimeout(() => {
        timer = null;
        last = text;
        report(text, results);
      }, delay);
    },
    cancel,
  };
}
