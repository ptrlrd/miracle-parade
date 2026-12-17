export const SYNC_RETRY_DELAYS = [4000, 15000, 45000] as const;

export function syncRetryDelay(failures: number): number | null {
  return failures >= 1 && failures <= SYNC_RETRY_DELAYS.length ? SYNC_RETRY_DELAYS[failures - 1] : null;
}
