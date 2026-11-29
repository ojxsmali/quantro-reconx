"use client";

import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
import { fetchCandles } from "@/lib/delta";
import { paperTrade, Kind, PaperTrade, FEE } from "@/lib/strategies";
import { run, label, Step, Label } from "@/lib/engine";

type Bot = { id: string; name: string; symbol: string; res: string; kind: Kind; days: number };

const BOTS: Bot[] = [
  { id: "btc-rev", name: "BTC mean-reversion", symbol: "BTCUSD", res: "5m", kind: "revert", days: 30 },
  { id: "eth-brk", name: "ETH breakout", symbol: "ETHUSD", res: "15m", kind: "breakout", days: 30 },
  { id: "sol-trd", name: "SOL trend-follow", symbol: "SOLUSD", res: "15m", kind: "trend", days: 30 },
  { id: "eth-trd", name: "ETH trend-follow", symbol: "ETHUSD", res: "5m", kind: "trend", days: 30 },
];

type Result = { trades: PaperTrade[]; steps: Step[]; lab: Label; lastCandle: number; candles: number };
type State = { status: "loading" } | { status: "error"; msg: string } | ({ status: "ok" } & Result);

const REFRESH_MS = 120_000;

async function evaluate(b: Bot): Promise<Result> {
  const c = await fetchCandles(b.symbol, b.res, b.days);
  const trades = paperTrade(b.kind, c);
  if (trades.length < 2) throw new Error("Not enough closed trades yet");
  const steps = run(trades);
  return { trades, steps, lab: label(trades, steps, steps.length - 1), lastCandle: c[c.length - 1].time, candles: c.length };
}

export default function Live() {
  const [state, setState] = useState<Record<string, State>>(() => Object.fromEntries(BOTS.map((b) => [b.id, { status: "loading" }])));
  const [checked, setChecked] = useState<Date | null>(null);

  const refresh = useCallback(() => {
    BOTS.forEach((b) =>
      evaluate(b)
        .then((r) => setState((s) => ({ ...s, [b.id]: { status: "ok", ...r } })))
        .catch((e: Error) => setState((s) => ({ ...s, [b.id]: { status: "error", msg: e.message } }))),
    );
    setChecked(new Date());
  }, []);

  useEffect(() => {
    refresh();
    const id = setInterval(refresh, REFRESH_MS);
    return () => clearInterval(id);
  }, [refresh]);

  const ok = BOTS.map((b) => state[b.id]).filter((s): s is { status: "ok" } & Result => s.status === "ok");
  const saved = ok.reduce((a, s) => a + (s.steps[s.steps.length - 1].bbEq - s.steps[s.steps.length - 1].naiveEq), 0);

  return (
    <main className="mx-auto max-w-[1240px] px-4 pb-20 sm:px-6">
      <header className="flex items-center justify-between border-b-4 border-ink py-4">
        <Link href="/" className="flex items-baseline gap-3">
          <span className="wide text-xl font-black tracking-tight sm:text-2xl">Quantro</span>
          <span className="hidden font-mono text-xs font-bold text-muted sm:inline">by Team ReconX</span>
        </Link>
        <button onClick={refresh} className="press bg-label px-4 py-1.5 text-sm font-black">↻ Refresh now</button>
      </header>

      <section className="py-10">
        <p className="flex items-center gap-2 font-mono text-sm font-bold text-muted">
          <span className="inline-block size-2.5 animate-pulse rounded-full bg-fresh" /> Live · Delta Exchange public market data
        </p>
        <h1 className="narrow mt-2 text-[clamp(44px,7vw,92px)] font-black leading-[0.9] tracking-tight">
          Real candles. Real bots. <span className="bg-label px-2">Live labels.</span>
        </h1>
        <p className="mt-5 max-w-3xl text-lg text-muted">
          Four simple paper bots trade the last 30 days of real Delta perpetuals (fees of {FEE * 100}% a side included).
          Quantro reads their closed trades and labels each one. Re-checked every {REFRESH_MS / 60000} minutes
          {checked && <> · last check {checked.toLocaleTimeString()}</>}.
        </p>
        {ok.length > 0 && (
          <div className="mt-6 inline-flex items-baseline gap-3 border-4 border-ink bg-ink px-5 py-3 text-label">
            <span className="wide tnum text-4xl font-black">{saved >= 0 ? "+" : "−"}{Math.abs(saved).toFixed(1)}R</span>
            <span className="font-bold">kept by Quantro across {ok.length} bots vs. leaving them alone</span>
          </div>
        )}
      </section>

      <div className="grid gap-6 md:grid-cols-2">
        {BOTS.map((b) => <BotCard key={b.id} bot={b} s={state[b.id]} />)}
      </div>

      <p className="mt-10 max-w-3xl text-sm text-muted">
        Paper trading only: no orders are sent. Bots enter at a candle close with an ATR stop, and stops are checked before targets inside a candle.
        1R = the distance to the stop. In Round 2 the same detector reads a real account&apos;s fills through Delta&apos;s authenticated API.
      </p>
    </main>
  );
}

function BotCard({ bot, s }: { bot: Bot; s: State }) {
  if (s.status === "loading") return <div className="slab animate-pulse p-6 font-bold text-muted">Loading {bot.symbol} {bot.res} from Delta…</div>;
  if (s.status === "error") return <div className="slab p-6"><b>{bot.name}</b><p className="mt-2 text-stamp">{s.msg}</p></div>;
  const last = s.steps[s.steps.length - 1];
  const tone = s.lab.verdict === "FRESH" ? "text-fresh" : s.lab.verdict === "EXPIRED" ? "text-stamp" : "text-ink";
  const lastTrade = s.trades[s.trades.length - 1];
  return (
    <article className="slab overflow-hidden">
      <div className="flex items-start justify-between gap-3 bg-ink px-5 py-3 text-label">
        <div>
          <div className="narrow text-2xl font-black leading-none">{bot.name}</div>
          <div className="mt-1 font-mono text-xs opacity-80">{bot.symbol} perpetual · {bot.res} · {s.candles.toLocaleString()} candles · newest {new Date(s.lastCandle * 1000).toLocaleString()}</div>
        </div>
      </div>
      <div className="p-5">
        <div className="flex items-end justify-between gap-3">
          <div>
            <div className="text-xs font-bold uppercase tracking-wide text-muted">Chance the edge is alive</div>
            <div className={`wide tnum text-5xl font-black leading-none ${tone}`}>{Math.round(last.pAlive * 100)}%</div>
          </div>
          <span key={s.lab.verdict} className={`stamp stamp-anim text-lg ${tone}`}>{s.lab.verdict}</span>
        </div>
        <Spark steps={s.steps} />
        <dl className="grid grid-cols-3 gap-2 border-y-2 border-ink/15 py-2 font-mono text-sm">
          <Cell k="Trades" v={`${s.trades.length}`} />
          <Cell k="Left alone" v={fmt(last.naiveEq)} bad={last.naiveEq < 0} />
          <Cell k="With Quantro" v={fmt(last.bbEq)} bad={last.bbEq < 0} />
          <Cell k="Size now" v={last.size === 0 ? "benched" : `${Math.round(last.size * 100)}%`} />
          <Cell k="Best before" v={s.lab.bestBefore === null ? "—" : s.lab.bestBefore <= 10 ? "never fresh" : `trade #${s.lab.bestBefore}`} />
          <Cell k="Last trade" v={new Date(lastTrade.time * 1000).toLocaleDateString(undefined, { day: "numeric", month: "short" })} />
        </dl>
        <ul className="mt-3 space-y-1 text-[15px] leading-snug">
          {s.lab.lines.map((l) => <li key={l} className="flex gap-2"><span className="font-black">→</span>{l}</li>)}
        </ul>
      </div>
    </article>
  );
}

const fmt = (v: number) => `${v >= 0 ? "+" : "−"}${Math.abs(v).toFixed(1)}R`;

function Cell({ k, v, bad }: { k: string; v: string; bad?: boolean }) {
  return (
    <div>
      <dt className="text-xs text-muted">{k}</dt>
      <dd className={`tnum font-bold ${bad ? "text-stamp" : ""}`}>{v}</dd>
    </div>
  );
}

function Spark({ steps }: { steps: Step[] }) {
  const W = 600, H = 120;
  let lo = 0, hi = 0;
  for (const s of steps) { lo = Math.min(lo, s.naiveEq, s.bbEq); hi = Math.max(hi, s.naiveEq, s.bbEq); }
  if (hi - lo < 1) hi = lo + 1;
  const x = (i: number) => (i / Math.max(1, steps.length - 1)) * W;
  const y = (v: number) => 4 + (1 - (v - lo) / (hi - lo)) * (H - 8);
  const p = (k: "naiveEq" | "bbEq") => steps.map((s, i) => `${i ? "L" : "M"}${x(i).toFixed(1)},${y(s[k]).toFixed(1)}`).join("");
  return (
    <svg viewBox={`0 0 ${W} ${H}`} className="my-3 w-full" role="img" aria-label="Equity left alone vs with Quantro">
      <line x1={0} x2={W} y1={y(0)} y2={y(0)} stroke="#121212" strokeDasharray="4 5" opacity={0.35} />
      <path d={p("naiveEq")} fill="none" stroke="#121212" strokeWidth={2.5} />
      <path d={p("bbEq")} fill="none" stroke="#0e8a4f" strokeWidth={4} />
    </svg>
  );
}
