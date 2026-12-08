const ENDPOINT = "/api/editor/pulse";

function send(body: Record<string, string | number | boolean>): void {
  void fetch(ENDPOINT, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify(body),
    keepalive: true,
    credentials: "omit",
  }).catch(() => {});
}

export function countView(path: string, lang: string): void {
  send({ kind: "view", path, lang });
}

export function countSearch(query: string, lang: string, results: number, clicked: boolean): void {
  send({ kind: "search", query, lang, results, clicked });
}
