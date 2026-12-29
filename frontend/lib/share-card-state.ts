export type CardState =
  | { status: "making" }
  | { status: "failed" }
  | { status: "ready"; blob: Blob; src: string };

const CARD_PATIENCE = 20_000;

export async function makeCard(draw: () => Promise<Blob>, patience = CARD_PATIENCE): Promise<CardState> {
  let timer: ReturnType<typeof setTimeout> | undefined;
  const late = new Promise<never>((_, fail) => {
    timer = setTimeout(() => fail(new Error("The picture took too long.")), patience);
  });
  try {
    const blob = await Promise.race([Promise.resolve().then(draw), late]);
    return { status: "ready", blob, src: URL.createObjectURL(blob) };
  } catch {
    return { status: "failed" };
  } finally {
    clearTimeout(timer);
  }
}
