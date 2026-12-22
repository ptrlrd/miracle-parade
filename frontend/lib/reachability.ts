const UP_FOR_MS = 10_000;
const DOWN_FOR_MS = 3_000;

let last: { at: number; up: boolean } | null = null;
let probing: Promise<boolean> | null = null;

function refresh(probe: () => Promise<boolean>): Promise<boolean> {
  probing ??= probe()
    .catch(() => false)
    .then((up) => {
      last = { at: Date.now(), up };
      return up;
    })
    .finally(() => {
      probing = null;
    });
  return probing;
}

export function remembered(probe: () => Promise<boolean>): Promise<boolean> {
  if (!last) return refresh(probe);
  if (Date.now() - last.at >= (last.up ? UP_FOR_MS : DOWN_FOR_MS)) void refresh(probe);
  return Promise.resolve(last.up);
}

export function forgetReachability(): void {
  last = null;
  probing = null;
}
