import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { createSearchReporter, reportableQuery, SEARCH_MAX_LENGTH, SEARCH_MIN_LENGTH, SEARCH_SETTLE_MS } from "./search-report";

beforeEach(() => {
  vi.useFakeTimers();
});

afterEach(() => {
  vi.useRealTimers();
});

describe("list search reporting", () => {
  it("reports a query once, after it has stopped changing, with its result count", () => {
    const report = vi.fn();
    const reporter = createSearchReporter(report);
    for (const typed of ["k", "ko", "koi"]) {
      reporter.update(typed, 9);
      vi.advanceTimersByTime(300);
    }
    expect(report).not.toHaveBeenCalled();
    vi.advanceTimersByTime(SEARCH_SETTLE_MS);
    expect(report).toHaveBeenCalledTimes(1);
    expect(report).toHaveBeenCalledWith("koi", 9);
  });

  it("does not report the same query again when the list is recomputed", () => {
    const report = vi.fn();
    const reporter = createSearchReporter(report);
    reporter.update("koi", 3);
    vi.advanceTimersByTime(SEARCH_SETTLE_MS);
    reporter.update("koi", 3);
    reporter.update(" koi ", 3);
    vi.advanceTimersByTime(SEARCH_SETTLE_MS * 2);
    expect(report).toHaveBeenCalledTimes(1);
  });

  it("reports a different query and searches that find nothing", () => {
    const report = vi.fn();
    const reporter = createSearchReporter(report);
    reporter.update("koi", 3);
    vi.advanceTimersByTime(SEARCH_SETTLE_MS);
    reporter.update("zzzz", 0);
    vi.advanceTimersByTime(SEARCH_SETTLE_MS);
    expect(report.mock.calls).toEqual([["koi", 3], ["zzzz", 0]]);
  });

  it("never reports an empty, blank or too short query", () => {
    const report = vi.fn();
    const reporter = createSearchReporter(report);
    for (const query of ["", "   ", "k".repeat(SEARCH_MIN_LENGTH - 1)]) {
      reporter.update(query, 5);
      vi.advanceTimersByTime(SEARCH_SETTLE_MS * 2);
    }
    expect(report).not.toHaveBeenCalled();
  });

  it("waits while the results are not final and drops a pending report when cancelled", () => {
    const report = vi.fn();
    const reporter = createSearchReporter(report);
    reporter.update("koi", null);
    vi.advanceTimersByTime(SEARCH_SETTLE_MS * 2);
    expect(report).not.toHaveBeenCalled();
    reporter.update("koi", 3);
    reporter.cancel();
    vi.advanceTimersByTime(SEARCH_SETTLE_MS * 2);
    expect(report).not.toHaveBeenCalled();
  });

  it("clearing the box before it settles reports nothing", () => {
    const report = vi.fn();
    const reporter = createSearchReporter(report);
    reporter.update("koi", 3);
    vi.advanceTimersByTime(500);
    reporter.update("", 100);
    vi.advanceTimersByTime(SEARCH_SETTLE_MS * 2);
    expect(report).not.toHaveBeenCalled();
  });
});

describe("reportableQuery", () => {
  it("measures by characters and accepts one-character CJK, kana and Hangul queries", () => {
    for (const query of ["鯉", "猫", "こ", "コ", "한", "ab", "🐟🐟"]) expect(reportableQuery(query), query).not.toBeNull();
    for (const query of ["k", "a", " k ", "🐟", ""]) expect(reportableQuery(query), query).toBeNull();
  });

  it("normalizes case, width and whitespace", () => {
    expect(reportableQuery("  Koi   FISH ")).toBe("koi fish");
    expect(reportableQuery("ＫＯＩ")).toBe("koi");
  });

  it("refuses text longer than the backend keeps", () => {
    expect(reportableQuery("a".repeat(SEARCH_MAX_LENGTH))).not.toBeNull();
    expect(reportableQuery("a".repeat(SEARCH_MAX_LENGTH + 1))).toBeNull();
    expect(reportableQuery("鯉".repeat(SEARCH_MAX_LENGTH + 1))).toBeNull();
  });
});

describe("reporter with normalization", () => {
  it("counts Koi and koi as one report and a lone CJK character as one", () => {
    const report = vi.fn();
    const reporter = createSearchReporter(report);
    reporter.update("Koi", 3);
    vi.advanceTimersByTime(SEARCH_SETTLE_MS);
    reporter.update(" koi ", 3);
    vi.advanceTimersByTime(SEARCH_SETTLE_MS);
    reporter.update("鯉", 4);
    vi.advanceTimersByTime(SEARCH_SETTLE_MS);
    expect(report.mock.calls).toEqual([["koi", 3], ["鯉", 4]]);
  });
});
