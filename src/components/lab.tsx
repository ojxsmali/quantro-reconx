"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { SCENARIOS, Scenario, simulateTrades, run, label, POLICY } from "@/lib/engine";
import { LabelCard } from "./label-card";

const W = 1000, H = 400, RIB = 80, PAD = 8;

type Preset = Scenario["id"] | "custom";

export function Lab() {
  const [pick, setPick] = useState<Preset>("btc-revert");
  const [custom, setCustom] = useState({ decayAt: 260, pDead: 0.36, seed: 3 });
  const [at, setAt] = useState(499);
  const [playing, setPlaying] = useState(false);
  const [truth, setTruth] = useState(true);

  const sc: Scenario = useMemo(() => {
    if (pick !== "custom") return SCENARIOS.find((s) => s.id === pick)!;
    return {
      id: "custom", name: "Your bot", market: "Drag the red line to kill its edge",
      blurb: "Pick when the edge dies and how badly. Quantro does not know either.",
      n: 500, decayAt: custom.decayAt, recoverAt: null,
      pAlive: 0.5, pDead: custom.pDead, avgWin: 1.45, slipAlive: 0.04, slipDead: 0.08, seed: custom.seed,
    };
  }, [pick, custom]);

  const trades = useMemo(() => simulateTrades(sc), [sc]);
  const steps = useMemo(() => run(trades), [trades]);
  const lab = useMemo(() => label(trades, steps, at), [trades, steps, at]);

  // play: replay the bot's life at ~70 trades/s
  useEffect(() => {
    if (!playing) return;
    const id = setInterval(() => {
      setAt((a) => {
        if (a >= sc.n - 1) { setPlaying(false); return a; }
        return Math.min(sc.n - 1, a + 3);
      });
    }, 40);
    return () => clearInterval(id);
  }, [playing, sc.n]);

  const play = () => { if (at >= sc.n - 1) setAt(0); setPlaying(true); };

  const [lo, hi] = useMemo(() => {
    let lo = 0, hi = 0;
    for (const s of steps) { lo = Math.min(lo, s.naiveEq, s.stopEq, s.bbEq); hi = Math.max(hi, s.naiveEq, s.stopEq, s.bbEq); }
    return [lo - 4, hi + 4];
  }, [steps]);
  const x = (i: number) => PAD + (i / (sc.n - 1)) * (W - 2 * PAD);
  const y = (v: number) => PAD + (1 - (v - lo) / (hi - lo)) * (H - 2 * PAD);
  const path = (k: "naiveEq" | "stopEq" | "bbEq") =>
    steps.slice(0, at + 1).map((s, j) => `${j ? "L" : "M"}${x(s.i).toFixed(1)},${y(s[k]).toFixed(1)}`).join("");
  const cur = steps[at];
  const stopAt = steps.find((s) => s.stopped)?.i ?? null;

  // drag the decay line on "Your bot"
  const svg = useRef<SVGSVGElement>(null);
  const dragging = useRef(false);
  const toTrade = (clientX: number) => {
    const r = svg.current!.getBoundingClientRect();
    const f = ((clientX - r.left) / r.width) * W;
    return Math.round(Math.max(60, Math.min(480, ((f - PAD) / (W - 2 * PAD)) * (sc.n - 1))));
  };

  const dead0 = sc.decayAt, dead1 = sc.recoverAt ?? sc.n - 1;

  return (
    <div className="grid gap-6 xl:grid-cols-[1fr_380px]">
      <div className="slab p-4 sm:p-5">
        {/* scenario tabs */}
        <div className="flex flex-wrap gap-2">
          {[...SCENARIOS.map((s) => ({ id: s.id, name: s.name })), { id: "custom", name: "Your bot ✎" }].map((t) => (
            <button
              key={t.id}
              onClick={() => { setPick(t.id); setAt(499); setPlaying(false); }}
              className={`press px-3 py-1.5 text-sm font-bold ${pick === t.id ? "bg-ink text-label" : "bg-card"}`}
            >
              {t.name}
            </button>
          ))}
        </div>
        <p className="mt-3 text-muted">{sc.blurb}</p>

        {/* chart */}
        <svg
          ref={svg}
          viewBox={`0 0 ${W} ${H + RIB + 30}`}
          className={`mt-4 w-full touch-none select-none ${pick === "custom" ? "cursor-ew-resize" : ""}`}
          onPointerDown={(e) => {
            if (pick !== "custom") return;
            dragging.current = true;
            (e.target as Element).setPointerCapture?.(e.pointerId);
            setCustom((c) => ({ ...c, decayAt: toTrade(e.clientX) }));
          }}
          onPointerMove={(e) => { if (dragging.current) setCustom((c) => ({ ...c, decayAt: toTrade(e.clientX) })); }}
          onPointerUp={() => { dragging.current = false; }}
          role="img"
          aria-label="Equity of the same bot run three ways, with its position size underneath"
        >
          <defs>
            <pattern id="hatch" width="10" height="10" patternUnits="userSpaceOnUse" patternTransform="rotate(45)">
              <rect width="10" height="10" fill="#d7261e" opacity="0.06" />
              <line x1="0" y1="0" x2="0" y2="10" stroke="#d7261e" strokeWidth="3" opacity="0.18" />
            </pattern>
          </defs>
          <rect x={0} y={0} width={W} height={H} fill="#fffdf7" />
          {truth && dead0 !== null && (
            <g>
              <rect x={x(dead0)} y={0} width={x(dead1) - x(dead0)} height={H + RIB + 4} fill="url(#hatch)" />
              <line x1={x(dead0)} x2={x(dead0)} y1={0} y2={H + RIB + 4} stroke="#d7261e" strokeWidth={pick === "custom" ? 4 : 2.5} />
              <text x={x(dead0) + 8} y={20} fill="#d7261e" fontWeight={800} fontSize={16}>
                edge dies{pick === "custom" ? " · drag me" : ""}
              </text>
            </g>
          )}
          <line x1={0} x2={W} y1={y(0)} y2={y(0)} stroke="#121212" strokeWidth={1} strokeDasharray="4 5" opacity={0.4} />
          <path d={path("naiveEq")} fill="none" stroke="#121212" strokeWidth={3} />
          <path d={path("stopEq")} fill="none" stroke="#8d897d" strokeWidth={2.5} strokeDasharray="8 6" />
          <path d={path("bbEq")} fill="none" stroke="#0e8a4f" strokeWidth={5} strokeLinejoin="round" />
          {stopAt !== null && stopAt <= at && (
            <g transform={`translate(${x(stopAt)},${y(steps[stopAt].stopEq)})`}>
              <circle r={7} fill="#8d897d" stroke="#121212" strokeWidth={2} />
              <text x={10} y={-10} fontSize={14} fontWeight={700} fill="#55524a">stop-loss quits</text>
            </g>
          )}
          <circle cx={x(cur.i)} cy={y(cur.bbEq)} r={8} fill="#0e8a4f" stroke="#121212" strokeWidth={2.5} />
          <circle cx={x(cur.i)} cy={y(cur.naiveEq)} r={6} fill="#121212" />

          {/* throttle ribbon: size of each trade */}
          <g transform={`translate(0,${H + 6})`}>
            <rect width={W} height={RIB} fill="#121212" opacity={0.05} />
            {steps.slice(0, at + 1).map((s, j) => {
              const size = j === 0 ? 1 : steps[j - 1].size;
              const w = (W - 2 * PAD) / sc.n + 0.6;
              return size === 0 ? (
                <rect key={j} x={x(s.i)} y={RIB - 6} width={w} height={6} fill="#2f5bea" />
              ) : (
                <rect key={j} x={x(s.i)} y={RIB - size * RIB} width={w} height={size * RIB} fill={size < 1 ? "#ffd60a" : "#121212"} opacity={size < 1 ? 1 : 0.85} />
              );
            })}
            <text x={6} y={RIB + 20} fontSize={17} fill="#55524a" fontFamily="var(--font-mono)">
              position size per trade · yellow = trimmed · blue = benched (paper only)
            </text>
          </g>
        </svg>

        <div className="mt-2 flex flex-wrap items-center gap-x-5 gap-y-2 text-sm font-semibold">
          <Key c="#121212" t="Bot left alone" />
          <Key c="#8d897d" dash t={`${POLICY.stopDD}R drawdown stop`} />
          <Key c="#0e8a4f" thick t="With Quantro" />
          <label className="ml-auto flex cursor-pointer items-center gap-2 text-muted">
            <input type="checkbox" checked={truth} onChange={(e) => setTruth(e.target.checked)} className="size-4 accent-[#d7261e]" />
            show the truth (the detector never sees it)
          </label>
        </div>

        {/* transport */}
        <div className="mt-4 flex flex-wrap items-center gap-3">
          <button onClick={() => (playing ? setPlaying(false) : play())} className="press bg-label px-5 py-2.5 text-lg font-black">
            {playing ? "❚❚ Pause" : at >= sc.n - 1 ? "▶ Replay its life" : "▶ Play"}
          </button>
          <input
            type="range" min={0} max={sc.n - 1} value={at}
            onChange={(e) => { setPlaying(false); setAt(+e.target.value); }}
            className="min-w-40 flex-1" aria-label="Trade number"
          />
          <span className="tnum font-mono text-sm font-bold">trade #{at + 1}</span>
        </div>

        {pick === "custom" && (
          <div className="mt-4 grid gap-4 border-t-2 border-dashed border-rule pt-4 sm:grid-cols-[1fr_auto]">
            <label className="text-sm font-bold">
              How badly does the edge die? win rate after: {Math.round(custom.pDead * 100)}%
              <input type="range" min={30} max={50} value={Math.round(custom.pDead * 100)}
                onChange={(e) => setCustom((c) => ({ ...c, pDead: +e.target.value / 100 }))} className="mt-1 block w-full" />
              <span className="font-normal text-muted">Before: 50%. Average win 1.45R, loss 1R, so break-even is about 41%.</span>
            </label>
            <button onClick={() => setCustom((c) => ({ ...c, seed: c.seed + 1 }))} className="press self-start bg-card px-4 py-2 font-bold">
              🎲 New luck
            </button>
          </div>
        )}
      </div>

      <LabelCard sc={sc} step={cur} lab={lab} final={{ naive: steps[sc.n - 1].naiveEq, stop: steps[sc.n - 1].stopEq, bb: steps[sc.n - 1].bbEq }} showFinal={at >= sc.n - 1} />
    </div>
  );
}

function Key({ c, t, dash, thick }: { c: string; t: string; dash?: boolean; thick?: boolean }) {
  return (
    <span className="flex items-center gap-2">
      <svg width="28" height="10"><line x1="0" x2="28" y1="5" y2="5" stroke={c} strokeWidth={thick ? 5 : 3} strokeDasharray={dash ? "6 4" : undefined} /></svg>
      {t}
    </span>
  );
}
