export const SEARCH_SETTLE_MS = 1500;
export const SEARCH_MIN_LENGTH = 2;
export const SEARCH_MAX_LENGTH = 60;

const WORD_PER_CHARACTER = /[\u3040-\u30ff\u3400-\u4dbf\u4e00-\u9fff\uac00-\ud7af\uf900-\ufaff]/u;

export function reportableQuery(raw: string): string | null {
  const text = raw.normalize("NFKC").toLowerCase().split(/\s+/).filter(Boolean).join(" ");
  const length = [...text].length;
  if (length === 0 || length > SEARCH_MAX_LENGTH) return null;
  if (length < SEARCH_MIN_LENGTH && !WORD_PER_CHARACTER.test(text)) return null;
  return text;
}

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
      const text = reportableQuery(query);
      if (results === null || text === null || text === last) return;
      timer = setTimeout(() => {
        timer = null;
        last = text;
        report(text, results);
      }, delay);
    },
    cancel,
  };
}
