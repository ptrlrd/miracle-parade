import { withoutNameSymbols, type MarketCardModel } from "./market";
import { withinDeadline } from "./symbols";

const FIRST_ATTEMPT_MS = 6000;
const OVERALL_MS = 15_000;
const MIN_FALLBACK_MS = 1000;

export async function renderWithFallback(
  render: (model: MarketCardModel) => Promise<ArrayBuffer>,
  model: MarketCardModel,
  firstMs = FIRST_ATTEMPT_MS,
  overallMs = OVERALL_MS,
): Promise<ArrayBuffer> {
  const started = Date.now();
  try {
    return await withinDeadline(Promise.resolve().then(() => render(model)), firstMs);
  } catch {
    const left = Math.max(overallMs - (Date.now() - started), MIN_FALLBACK_MS);
    return withinDeadline(
      Promise.resolve().then(() => render(withoutNameSymbols(model))),
      left,
    );
  }
}
