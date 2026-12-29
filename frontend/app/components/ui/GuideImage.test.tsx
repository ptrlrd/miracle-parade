import { NextIntlClientProvider } from "next-intl";
import { renderToStaticMarkup } from "react-dom/server";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import eng from "@/messages/eng.json";

const pictures = vi.hoisted(() => ({ attempt: 1 as number | null }));
vi.mock("./use-retried-picture", async (original) => ({
  ...(await original<typeof import("./use-retried-picture")>()),
  useRetriedPicture: () =>
    pictures.attempt === null ? null : { attempt: pictures.attempt, ref: () => undefined, onError: () => undefined },
}));
vi.mock("@/i18n/navigation", () => ({ Link: () => null }));

import { Markdown } from "./Markdown";
import { afterError, RETRY_AFTER_MS, retryLater } from "./use-retried-picture";

const PICTURE = "https://cdn.miracleparade.com/icons/guides/islets/garlic-garden-piece-order.webp";
const help = () =>
  renderToStaticMarkup(
    <NextIntlClientProvider locale="eng" messages={eng} timeZone="UTC">
      <Markdown>{`1. **Pink:** one square left.\n\n![The order](${PICTURE})`}</Markdown>
    </NextIntlClientProvider>,
  );

describe("a picture inside written help", () => {
  it.each([1, 2])("has its text for screen readers and the same address on attempt %i", (attempt) => {
    pictures.attempt = attempt;
    const html = help();
    expect(html).toContain(`src="${PICTURE}"`);
    expect(html).toContain('alt="The order"');
    expect(html).toContain('aria-haspopup="dialog"');
  });

  it("leaves no empty button behind when both attempts failed, and keeps the steps", () => {
    pictures.attempt = null;
    const html = help();
    expect(html).not.toMatch(/<button|<img/);
    expect(html).toContain("one square left.");
  });
});

describe("a picture that does not load", () => {
  beforeEach(() => void vi.useFakeTimers());
  afterEach(() => void vi.useRealTimers());

  it("is asked for once more after a pause, however often the first failure is reported", () => {
    const waiting = afterError(afterError("first"));
    expect(waiting).toBe("waiting");
    const retry = vi.fn();
    retryLater(waiting, retry);
    vi.advanceTimersByTime(RETRY_AFTER_MS - 1);
    expect(retry).not.toHaveBeenCalled();
    vi.advanceTimersByTime(1);
    expect(retry).toHaveBeenCalledOnce();
  });

  it("is given up after the second failure, with no third request", () => {
    expect(afterError("second")).toBe("failed");
    const retry = vi.fn();
    for (const settled of ["first", "second", "failed"] as const) retryLater(settled, retry);
    vi.runAllTimers();
    expect(retry).not.toHaveBeenCalled();
  });

  it("is not asked for again once the page has moved on", () => {
    const retry = vi.fn();
    retryLater("waiting", retry)?.();
    vi.runAllTimers();
    expect(retry).not.toHaveBeenCalled();
  });
});
