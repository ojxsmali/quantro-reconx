import { describe, expect, it } from "vitest";
import { SCENARIOS, simulateTrades, run, label, monteCarlo, createDetector, sizeFor } from "./engine";

const byId = (id: string) => SCENARIOS.find((s) => s.id === id)!;
const play = (id: string) => { const t = simulateTrades(byId(id)); return { t, s: run(t) }; };

describe("simulation", () => {
  it("is deterministic", () => {
    expect(simulateTrades(byId("btc-revert"))).toEqual(simulateTrades(byId("btc-revert")));
  });
  it("marks the dead regime", () => {
    const t = simulateTrades(byId("btc-revert"));
    expect(t[209].regime).toBe("alive");
    expect(t[210].regime).toBe("dead");
  });
});

describe("detector", () => {
  it("posterior over run lengths stays normalised and in range", () => {
    const d = createDetector();
    for (const t of simulateTrades(byId("btc-revert"))) {
      d.update(t.r);
      const r = d.read();
      expect(r.pAlive).toBeGreaterThanOrEqual(0);
      expect(r.pAlive).toBeLessThanOrEqual(1);
      expect(r.pBroke).toBeLessThanOrEqual(1 + 1e-9);
    }
  });
  it("finds the BTC break within 60 trades and dates it near the truth", () => {
    const { t, s } = play("btc-revert");
    const cut = s.find((x) => x.i >= 210 && x.size <= 0.5)!;
    expect(cut.i - 210).toBeLessThan(60);
    const l = label(t, s, 499);
    expect(l.verdict).toBe("EXPIRED");
    expect(Math.abs(l.bestBefore! - 210)).toBeLessThan(30);
  });
  it("leaves the healthy ETH bot alone", () => {
    const { s } = play("eth-carry");
    expect(s.some((x) => x.i >= 40 && x.size === 0)).toBe(false);
    const last = s[s.length - 1];
    expect(last.bbEq / last.naiveEq).toBeGreaterThan(0.95);
    expect(last.stopped).toBe(true); // the blunt drawdown stop kills it
  });
  it("benches SOL and re-promotes it when the edge returns", () => {
    const { s } = play("sol-breakout");
    const bench = s.find((x) => x.i >= 40 && x.size === 0)!;
    expect(bench).toBeTruthy();
    expect(s.some((x) => x.i > bench.i && x.size === 1)).toBe(true);
    const last = s[s.length - 1];
    expect(last.bbEq).toBeGreaterThan(last.naiveEq);
  });
});

describe("policy", () => {
  it("size is monotone and clamped", () => {
    expect(sizeFor(0)).toBe(0);
    expect(sizeFor(1)).toBe(1);
    expect(sizeFor(0.5)).toBeLessThan(sizeFor(0.6));
  });
});

describe("monte carlo", () => {
  it("beats naive on decaying bots and keeps most of a healthy bot's profit", () => {
    const d = monteCarlo("decay", 60, "d");
    expect(d.bb).toBeGreaterThan(d.naive + 20);
    const h = monteCarlo("healthy", 60, "h");
    expect(h.bb / h.naive).toBeGreaterThan(0.9);
    expect(h.benchTime).toBeLessThan(0.05);
  });
});
