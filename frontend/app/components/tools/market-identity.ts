export const MARKET_MEMORY_KEY = "mp-market";
export const MARKET_CHANGE_EVENT = "mp-market-change";

export function forgetMarketIdentity(): void {
  try {
    const data: unknown = JSON.parse(window.localStorage.getItem(MARKET_MEMORY_KEY) ?? "null");
    if (!data || typeof data !== "object") return;
    const { starCode, server, name } = data as Record<string, unknown>;
    if (!starCode && !server && !name) return;
    window.localStorage.setItem(
      MARKET_MEMORY_KEY,
      JSON.stringify({ ...data, starCode: "", server: "", name: "" }),
    );
  } catch {
    return;
  }
  window.dispatchEvent(new Event(MARKET_CHANGE_EVENT));
}
