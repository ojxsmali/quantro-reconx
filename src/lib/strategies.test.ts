import { describe, expect, it } from "vitest";
import { paperTrade, FEE } from "./strategies";
import type { Candle } from "./delta";

// a quiet range with one spike up, then a fall back to the mean
function rangeWithSpike(): Candle[] {
  const c: Candle[] = [];
  for (let i = 0; i < 60; i++) {
    const p = 100 + (i % 2 ? 0.5 : -0.5);
    c.push({ time: i * 900, open: p, high: p + 0.6, low: p - 0.6, close: p, volume: 1 });
  }
  c.push({ time: 60 * 900, open: 100, high: 104, low: 100, close: 104, volume: 1 }); // spike: short signal
  for (let i = 61; i < 80; i++) c.push({ time: i * 900, open: 100, high: 100.6, low: 99.4, close: 100, volume: 1 });
  return c;
}

describe("paper bots", () => {
  it("mean-reversion fades the spike and wins after fees", () => {
    const t = paperTrade("revert", rangeWithSpike());
    expect(t.length).toBeGreaterThanOrEqual(1);
    const spike = t.find((x) => x.side === -1)!;
    expect(spike.win).toBe(true);
    expect(spike.slip).toBeGreaterThan(0);
  });

  it("charges fees on both sides in R", () => {
    const t = paperTrade("revert", rangeWithSpike());
    for (const x of t) expect(x.slip).toBeGreaterThan(2 * FEE * 90 / 10); // cost is positive and scaled by stop size
  });

  it("never reports a trade that is still open", () => {
    const c = rangeWithSpike().slice(0, 61); // spike, then one candle that hovers near it: neither stop nor target hit
    c.push({ time: 61 * 900, open: 104, high: 104.3, low: 103.8, close: 104, volume: 1 });
    expect(paperTrade("revert", c).filter((x) => x.time > c[60].time)).toHaveLength(0);
  });
});
