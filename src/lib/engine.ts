// Quantro engine: deterministic, pure TypeScript, no I/O.
// A live bot produces a stream of trades (in R = multiples of risk). At some
// unknown trade its edge may die (regime change, crowding, venue change).
// We detect it online with Bayesian changepoint detection (Adams & MacKay 2007),
// turn the posterior into P(edge alive), and throttle size instead of killing.

export type Trade = {
  i: number;
  r: number; // net R of the signal at full size (always observed: live or shadow)
  win: boolean;
  slip: number; // slippage cost in R (already inside r)
  regime: "alive" | "dead";
};

export type Scenario = {
  id: string;
  name: string;
  market: string;
  blurb: string;
  n: number;
  decayAt: number | null; // trade index where edge dies, null = never
  recoverAt: number | null; // trade index where edge comes back, null = never
  pAlive: number; // win prob while alive
  pDead: number; // win prob after decay
  avgWin: number; // R of an average win
  slipAlive: number;
  slipDead: number;
  seed: number;
};

export const SCENARIOS: Scenario[] = [
  {
    id: "btc-revert",
    name: "BTC perp mean-reversion",
    market: "BTCUSD perpetual · 15m",
    blurb: "Worked for months in a range. Then the market started trending and every fade got run over.",
    n: 500, decayAt: 210, recoverAt: null,
    pAlive: 0.52, pDead: 0.37, avgWin: 1.4, slipAlive: 0.04, slipDead: 0.09, seed: 7,
  },
  {
    id: "eth-carry",
    name: "ETH funding carry",
    market: "ETHUSD perpetual · 1h",
    blurb: "A healthy bot with ugly losing streaks. The test: does Quantro leave it alone?",
    n: 500, decayAt: null, recoverAt: null,
    pAlive: 0.5, pDead: 0.5, avgWin: 1.45, slipAlive: 0.04, slipDead: 0.04, seed: 21,
  },
  {
    id: "sol-breakout",
    name: "SOL breakout options",
    market: "SOL weekly calls · 1h",
    blurb: "Edge vanished for a choppy stretch, then came back. Benched, watched on paper, re-promoted.",
    n: 500, decayAt: 170, recoverAt: 320,
    pAlive: 0.5, pDead: 0.34, avgWin: 1.5, slipAlive: 0.05, slipDead: 0.1, seed: 10,
  },
];

// ---------- seeded RNG ----------
export function rng(seed: number) {
  let s = seed >>> 0 || 1;
  return () => {
    s ^= s << 13; s >>>= 0;
    s ^= s >>> 17;
    s ^= s << 5; s >>>= 0;
    return s / 4294967296;
  };
}

export function isDead(sc: Scenario, i: number) {
  if (sc.decayAt === null || i < sc.decayAt) return false;
  return sc.recoverAt === null || i < sc.recoverAt;
}

export function simulateTrades(sc: Scenario): Trade[] {
  const rand = rng(sc.seed * 7919 + 13);
  const out: Trade[] = [];
  for (let i = 0; i < sc.n; i++) {
    const dead = isDead(sc, i);
    const p = dead ? sc.pDead : sc.pAlive;
    const win = rand() < p;
    const gross = win ? sc.avgWin * (0.6 + 0.8 * rand()) : -(0.85 + 0.3 * rand());
    const slipMean = dead ? sc.slipDead : sc.slipAlive;
    const slip = Math.max(0, slipMean * (0.4 + 1.2 * rand()));
    out.push({ i, r: gross - slip, win, slip, regime: dead ? "dead" : "alive" });
  }
  return out;
}

// ---------- Bayesian online changepoint detection ----------
// Model: r ~ N(mu, sigma^2), mu ~ N(mu0, s0^2) fresh after every changepoint.
// Run-length posterior truncated at MAXR for speed.
export type DetectorConfig = {
  hazard: number; // prior prob of a changepoint per trade
  sigma: number; // per-trade noise (R)
  mu0: number; // prior edge for a fresh regime
  s0: number; // prior uncertainty of that edge
  maxRun: number;
  // the first regime starts from the bot's paper / listing track record
  initMu: number;
  initS: number;
};

export const DEFAULT_DETECTOR: DetectorConfig = { hazard: 1 / 300, sigma: 1.2, mu0: 0, s0: 0.35, maxRun: 600, initMu: 0.15, initS: 0.1 };

export type Step = {
  i: number;
  pAlive: number; // P(current regime has mu > 0)
  edge: number; // posterior mean edge of current regime (R/trade)
  runMode: number; // most likely run length
  pChange: number; // P(run length < 20): "something changed recently"
  pBroke: number; // P(the original regime has ended at some point)
  original: boolean; // the original regime more likely than not still running
  size: number; // throttle applied to the NEXT trade (0..1)
  naiveEq: number;
  stopEq: number;
  bbEq: number;
  stopped: boolean;
};

function normCdf(x: number) {
  // Abramowitz-Stegun 7.1.26
  const t = 1 / (1 + 0.3275911 * Math.abs(x) / Math.SQRT2);
  const y = 1 - (((((1.061405429 * t - 1.453152027) * t) + 1.421413741) * t - 0.284496736) * t + 0.254829592) * t * Math.exp(-(x * x) / 2);
  return x >= 0 ? 0.5 * (1 + y) : 0.5 * (1 - y);
}

export function createDetector(cfg: DetectorConfig = DEFAULT_DETECTOR) {
  const v2 = cfg.sigma * cfg.sigma;
  // per run length: weight, sum of r, count
  let w = [1];
  let sum = [0];
  let cnt = [0];
  let init = [true];
  function post(k: number) {
    const m0 = init[k] ? cfg.initMu : cfg.mu0;
    const s0 = init[k] ? cfg.initS : cfg.s0;
    const prec = 1 / (s0 * s0) + cnt[k] / v2;
    const mean = (m0 / (s0 * s0) + sum[k] / v2) / prec;
    return { mean, var: 1 / prec };
  }
  return {
    update(r: number) {
      const L = w.length;
      const grow: number[] = new Array(L);
      const gauss = (m: number, v: number) => Math.exp(-((r - m) ** 2) / (2 * v)) / Math.sqrt(2 * Math.PI * v);
      for (let k = 0; k < L; k++) {
        const { mean, var: pv } = post(k);
        grow[k] = w[k] * gauss(mean, pv + v2) * (1 - cfg.hazard);
      }
      // a changepoint just before r: r is the first trade of a fresh regime,
      // so it is scored under the prior and the fresh run already contains it.
      const cp = cfg.hazard * gauss(cfg.mu0, cfg.s0 * cfg.s0 + v2);
      const nw = [cp, ...grow];
      const nsum = [r, ...sum.map((s) => s + r)];
      const ncnt = [1, ...cnt.map((c) => c + 1)];
      const ninit = [false, ...init];
      let z = 0;
      for (const x of nw) z += x;
      w = nw.map((x) => x / z);
      sum = nsum; cnt = ncnt; init = ninit;
      if (w.length > cfg.maxRun) {
        const tail = w.slice(cfg.maxRun - 1).reduce((a, b) => a + b, 0);
        w = w.slice(0, cfg.maxRun); w[cfg.maxRun - 1] = tail;
        sum = sum.slice(0, cfg.maxRun); cnt = cnt.slice(0, cfg.maxRun); init = init.slice(0, cfg.maxRun);
      }
    },
    read() {
      let pAlive = 0, edge = 0, best = 0, pChange = 0;
      // runMode = most likely length among runs that are NOT the original regime
      // when a break is likely; otherwise the whole history
      let fresh = 0, bestFresh = -1;
      for (let k = 0; k < w.length; k++) {
        const { mean, var: pv } = post(k);
        pAlive += w[k] * normCdf(mean / Math.sqrt(pv));
        edge += w[k] * mean;
        if (w[k] > w[best]) best = k;
        if (!init[k]) {
          fresh += w[k];
          if (bestFresh < 0 || w[k] > w[bestFresh]) bestFresh = k;
        }
        if (cnt[k] < 20) pChange += w[k];
      }
      return { pAlive, edge, runMode: fresh > 0.5 && bestFresh >= 0 ? cnt[bestFresh] : cnt[best], pChange, pBroke: fresh, original: !(fresh > 0.5) };
    },
  };
}

// ---------- throttle policy ----------
// size = how much of normal size the bot trades. Never a hard kill: at 0 the
// bot keeps "shadow trading" on paper so the detector can re-promote it.
export const POLICY = { warmup: 40, lo: 0.35, hi: 0.75, stopDD: 10 };

export function sizeFor(pAlive: number) {
  const x = (pAlive - POLICY.lo) / (POLICY.hi - POLICY.lo);
  return Math.max(0, Math.min(1, x));
}

export function run(trades: Trade[], cfg: DetectorConfig = DEFAULT_DETECTOR): Step[] {
  const det = createDetector(cfg);
  const steps: Step[] = [];
  let size = 1;
  let naive = 0, stopEq = 0, peak = 0, stopped = false, bb = 0;
  for (const t of trades) {
    naive += t.r;
    if (!stopped) {
      stopEq += t.r;
      peak = Math.max(peak, stopEq);
      if (peak - stopEq >= POLICY.stopDD) stopped = true;
    }
    bb += size * t.r;
    det.update(t.r);
    const s = det.read();
    size = t.i + 1 < POLICY.warmup ? 1 : sizeFor(s.pAlive);
    steps.push({ i: t.i, ...s, size, naiveEq: naive, stopEq, bbEq: bb, stopped });
  }
  return steps;
}

// ---------- the "label": plain-English explanation ----------
export type Label = {
  verdict: "FRESH" | "CHECK" | "EXPIRED";
  bestBefore: number | null; // estimated trade where edge died
  lines: string[];
};

const pct = (x: number) => `${Math.round(x * 100)}%`;

export function label(trades: Trade[], steps: Step[], at: number): Label {
  const s = steps[at];
  const verdict = s.pAlive >= POLICY.hi ? "FRESH" : s.pAlive <= POLICY.lo ? "EXPIRED" : "CHECK";
  const bestBefore = verdict === "FRESH" || s.original ? null : Math.max(0, at - s.runMode + 1);
  const lines: string[] = [];
  if (bestBefore === null) {
    lines.push(
      verdict === "FRESH"
        ? `Edge still looks alive: ${pct(s.pAlive)} chance this regime makes money.`
        : `No clear break yet, but the edge is thin: ${pct(s.pAlive)} chance it still pays.`,
    );
    if (s.size < 1) lines.push(`Size trimmed to ${pct(s.size)} of normal while it decides.`);
    lines.push(`Posterior edge ${s.edge >= 0 ? "+" : ""}${s.edge.toFixed(2)}R per trade.`);
    return { verdict, bestBefore, lines };
  }
  const split = bestBefore;
  const before = trades.slice(Math.max(0, split - 120), split);
  const after = trades.slice(split, at + 1);
  const stat = (xs: Trade[]) => {
    const n = Math.max(1, xs.length);
    return {
      win: xs.filter((t) => t.win).length / n,
      avg: xs.reduce((a, t) => a + t.r, 0) / n,
      slip: xs.reduce((a, t) => a + t.slip, 0) / n,
    };
  };
  const b = stat(before), a = stat(after);
  lines.push(
    split <= 10
      ? `It never had an edge: losing since its first trades (${after.length} trades of evidence).`
      : `Something changed around trade #${split} (${after.length} trades ago).`,
  );
  const sgn = (v: number) => `${v >= 0 ? "+" : ""}${v.toFixed(2)}R`;
  if (before.length < 20) {
    // too little history before the break to compare: describe the record itself
    lines.push(`Win rate ${pct(a.win)}, average trade ${sgn(a.avg)} after costs.`);
    lines.push(`Fees and slippage cost ${a.slip.toFixed(2)}R per trade.`);
  } else {
    if (b.win - a.win > 0.05) lines.push(`Win rate fell ${pct(b.win)} → ${pct(a.win)}.`);
    if (a.slip > b.slip * 1.4) lines.push(`Slippage up ${(a.slip / Math.max(1e-6, b.slip)).toFixed(1)}×: fills are getting worse.`);
    lines.push(`Avg trade ${sgn(b.avg)} → ${sgn(a.avg)}.`);
  }
  lines.push(
    s.size === 0
      ? `Benched: trading on paper only until the edge proves itself again.`
      : `Size cut to ${pct(s.size)} of normal while it decides.`,
  );
  return { verdict, bestBefore, lines };
}

// ---------- Monte Carlo evidence ----------
export type MCResult = {
  label: string;
  runs: number;
  naive: number; // mean final R
  stop: number;
  bb: number;
  delay: number | null; // median trades from decay to size<=0.5
  benched: number; // share of runs ever benched (size 0)
  benchTime: number; // share of trades (after warmup) spent benched
};

export function randomScenario(seed: number, kind: "decay" | "healthy" | "comeback"): Scenario {
  const r = rng(seed * 31 + 5);
  const decayAt = kind === "healthy" ? null : 120 + Math.floor(r() * 200);
  return {
    id: `mc-${kind}-${seed}`, name: "mc", market: "", blurb: "",
    n: 500,
    decayAt,
    recoverAt: kind === "comeback" && decayAt !== null ? decayAt + 120 + Math.floor(r() * 60) : null,
    pAlive: 0.48 + r() * 0.06,
    pDead: 0.34 + r() * 0.06,
    avgWin: 1.4 + r() * 0.15,
    slipAlive: 0.04,
    slipDead: kind === "healthy" ? 0.04 : 0.08,
    seed: seed + 1000,
  };
}

export function monteCarlo(kind: "decay" | "healthy" | "comeback", runs: number, title: string): MCResult {
  let naive = 0, stop = 0, bb = 0, benched = 0, benchT = 0, total = 0;
  const delays: number[] = [];
  for (let k = 0; k < runs; k++) {
    const sc = randomScenario(k + 1, kind);
    const steps = run(simulateTrades(sc));
    const last = steps[steps.length - 1];
    naive += last.naiveEq; stop += last.stopEq; bb += last.bbEq;
    if (steps.some((s) => s.i >= POLICY.warmup && s.size === 0)) benched++;
    for (const s of steps) if (s.i >= POLICY.warmup) { total++; if (s.size === 0) benchT++; }
    if (sc.decayAt !== null) {
      const hit = steps.find((s) => s.i >= sc.decayAt! && s.size <= 0.5);
      if (hit) delays.push(hit.i - sc.decayAt);
    }
  }
  delays.sort((a, b) => a - b);
  return {
    label: title, runs,
    naive: naive / runs, stop: stop / runs, bb: bb / runs,
    delay: delays.length ? delays[Math.floor(delays.length / 2)] : null,
    benched: benched / runs,
    benchTime: benchT / Math.max(1, total),
  };
}
