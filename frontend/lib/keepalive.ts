export const KEEPALIVE_BYTES = 60 * 1024;

let held = 0;

export function bodyBytes(body: string): number {
  return new TextEncoder().encode(body).length;
}

export function fitsKeepalive(bytes: number, alreadyHeld: number): boolean {
  return bytes + alreadyHeld <= KEEPALIVE_BYTES;
}

export function holdKeepalive(body: string): (() => void) | null {
  const bytes = bodyBytes(body);
  if (!fitsKeepalive(bytes, held)) return null;
  held += bytes;
  let holding = true;
  return () => {
    if (holding) held -= bytes;
    holding = false;
  };
}
