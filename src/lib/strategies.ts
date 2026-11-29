// Three deliberately simple paper bots. They turn real candles into closed
// trades measured in R (1R = the distance to the stop), which is exactly what
// Quantro's detector consumes. They are NOT meant to be good strategies:
// the point is to show Quantro judging live bots honestly.
import type { Candle } from "./delta";
import type { Trade } from "./engine";

export type Kind = "revert" | "breakout" | "trend";
export type PaperTrade = Trade & { time: number; side: 1 | -1 };

export const FEE = 0.0005; // assumed taker fee per side (0.05%)
const ATR_N = 14, LOOK = 20, MAX_BARS = 24;

function atr(c: Candle[], i: number) {
  let s = 0;
  for (let k = i - ATR_N + 1; k <= i; k++) {
    const p = c[k - 1].close;
    s += Math.max(c[k].high - c[k].low, Math.abs(c[k].high - p), Math.abs(c[k].low - p));
  }
  return s / ATR_N;
}

function ema(values: number[], n: number) {
  const a = 2 / (n + 1);
  const out: number[] = [];
  values.forEach((v, i) => out.push(i === 0 ? v : a * v + (1 - a) * out[i - 1]));
  return out;
}

// Entry signal at the close of bar i: side, stop distance, target distance (in price).
function signal(kind: Kind, c: Candle[], i: number, fast: number[], slow: number[]) {
  const a = atr(c, i);
  if (a <= 0) return null;
  const win = c.slice(i - LOOK, i);
  if (kind === "revert") {
    const m = win.reduce((s, x) => s + x.close, 0) / LOOK;
    const sd = Math.sqrt(win.reduce((s, x) => s + (x.close - m) ** 2, 0) / LOOK);
    if (sd <= 0) return null;
    if (c[i].close > m + 2 * sd) return { side: -1 as const, stop: 1.5 * a, target: c[i].close - m };
    if (c[i].close < m - 2 * sd) return { side: 1 as const, stop: 1.5 * a, target: m - c[i].close };
  }
  if (kind === "breakout") {
    const hi = Math.max(...win.map((x) => x.high)), lo = Math.min(...win.map((x) => x.low));
    if (c[i].close > hi) return { side: 1 as const, stop: a, target: 2 * a };
    if (c[i].close < lo) return { side: -1 as const, stop: a, target: 2 * a };
  }
  if (kind === "trend") {
    const up = fast[i] > slow[i] && fast[i - 1] <= slow[i - 1];
    const dn = fast[i] < slow[i] && fast[i - 1] >= slow[i - 1];
    if (up) return { side: 1 as const, stop: 1.5 * a, target: 3 * a };
    if (dn) return { side: -1 as const, stop: 1.5 * a, target: 3 * a };
  }
  return null;
}

// One position at a time. Stop is checked before target inside a bar (conservative).
export function paperTrade(kind: Kind, c: Candle[]): PaperTrade[] {
  const closes = c.map((x) => x.close);
  const fast = ema(closes, 9), slow = ema(closes, 21);
  const out: PaperTrade[] = [];
  let i = LOOK + 1;
  while (i < c.length - 1) {
    const s = signal(kind, c, i, fast, slow);
    if (!s || s.target <= 0) { i++; continue; }
    const entry = c[i].close;
    const stopPx = entry - s.side * s.stop, targetPx = entry + s.side * s.target;
    let exit = NaN, j = i + 1;
    for (; j < c.length && j <= i + MAX_BARS; j++) {
      const hitStop = s.side === 1 ? c[j].low <= stopPx : c[j].high >= stopPx;
      const hitTarget = s.side === 1 ? c[j].high >= targetPx : c[j].low <= targetPx;
      if (hitStop) { exit = stopPx; break; }
      if (hitTarget) { exit = targetPx; break; }
    }
    if (Number.isNaN(exit)) {
      if (j >= c.length) break; // still open at the latest candle: not closed yet
      exit = c[i + MAX_BARS].close; j = i + MAX_BARS;
    }
    const cost = (2 * FEE * entry) / s.stop;
    const gross = (s.side * (exit - entry)) / s.stop;
    const r = gross - cost;
    out.push({ i: out.length, r, win: r > 0, slip: cost, regime: "alive", time: c[j].time, side: s.side });
    i = j + 1;
  }
  return out;
}
